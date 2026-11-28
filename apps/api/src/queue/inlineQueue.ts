import type { AnalyzeJobData, AnalyzeQueue } from './analyzeQueue';

// In-process stand-in for BullMQ, used when there is no Redis (e.g. a single free-tier
// instance). Same contract: bounded concurrency, retries with exponential backoff, and a
// final-failure hook. Jobs live in memory, so they are lost on restart; the server fails
// leftover queued/active jobs on boot so no client polls one forever.

export interface InlineQueueOptions {
  handler: (data: AnalyzeJobData) => Promise<unknown>;
  /** Called once a job has failed its last attempt. */
  onFinalFailure: (data: AnalyzeJobData, err: unknown) => Promise<void>;
  concurrency: number;
  attempts: number;
  /** First retry delay; doubles on each further attempt. */
  backoffMs: number;
  sleep?: (ms: number) => Promise<void>;
  /**
   * Called once per job with a promise that settles when the job is finished (waiting time
   * included), e.g. Vercel's waitUntil so the function stays alive until then.
   */
  track?: (task: Promise<unknown>) => void;
}

export interface InlineQueue extends AnalyzeQueue {
  /** Resolves when nothing is waiting or running (used by tests). */
  idle(): Promise<void>;
  /** Stops accepting jobs and waits for running ones to finish. */
  close(): Promise<void>;
}

export function createInlineQueue(options: InlineQueueOptions): InlineQueue {
  const sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const waiting: AnalyzeJobData[] = [];
  // Job ids waiting or running (a duplicate enqueue is a no-op), with their completion callback.
  const known = new Map<number, () => void>();
  const running = new Set<Promise<void>>();
  let closed = false;
  let idleWaiters: (() => void)[] = [];

  function notifyIfIdle() {
    if (waiting.length === 0 && running.size === 0) {
      const waiters = idleWaiters;
      idleWaiters = [];
      for (const resolve of waiters) resolve();
    }
  }

  async function run(data: AnalyzeJobData): Promise<void> {
    for (let attempt = 1; attempt <= options.attempts; attempt++) {
      try {
        await options.handler(data);
        return;
      } catch (err) {
        if (attempt === options.attempts) {
          await options.onFinalFailure(data, err).catch((hookErr: unknown) => {
            console.error('[queue] could not record job failure', hookErr);
          });
          return;
        }
        console.error(
          `[queue] job ${data.jobId} attempt ${attempt}/${options.attempts} failed:`,
          err instanceof Error ? err.message : err,
        );
        await sleep(options.backoffMs * 2 ** (attempt - 1));
      }
    }
  }

  function pump() {
    while (running.size < options.concurrency && waiting.length > 0) {
      const data = waiting.shift();
      if (!data) break;
      const task = run(data).finally(() => {
        running.delete(task);
        known.get(data.jobId)?.();
        known.delete(data.jobId);
        pump();
        notifyIfIdle();
      });
      running.add(task);
    }
  }

  return {
    async enqueue(data) {
      if (closed) throw new Error('Queue is shutting down');
      if (known.has(data.jobId)) return;
      const finished = new Promise<void>((resolve) => known.set(data.jobId, resolve));
      options.track?.(finished);
      waiting.push(data);
      pump();
    },
    idle() {
      if (waiting.length === 0 && running.size === 0) return Promise.resolve();
      return new Promise((resolve) => idleWaiters.push(resolve));
    },
    async close() {
      closed = true;
      for (const dropped of waiting.splice(0)) {
        known.get(dropped.jobId)?.();
        known.delete(dropped.jobId);
      }
      await Promise.allSettled([...running]);
    },
  };
}
