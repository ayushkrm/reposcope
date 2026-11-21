import type { JobStatusResponse } from '@reposcope/shared';

export interface PollOptions {
  getJob: (jobId: number) => Promise<JobStatusResponse>;
  onStatus?: (status: JobStatusResponse) => void;
  intervalMs?: number;
  /** Give up eventually so a stuck job doesn't spin forever in the browser. */
  timeoutMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  signal?: AbortSignal;
}

export class PollTimeoutError extends Error {}
export class PollAbortedError extends Error {}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Polls GET /jobs/:id until the job is done or failed, reporting each status along the way. */
export async function pollJob(jobId: number, options: PollOptions): Promise<JobStatusResponse> {
  const interval = options.intervalMs ?? 2000;
  const timeout = options.timeoutMs ?? 5 * 60_000;
  const sleep = options.sleep ?? defaultSleep;
  const now = options.now ?? Date.now;
  const started = now();

  for (;;) {
    if (options.signal?.aborted) throw new PollAbortedError('Polling cancelled');
    const status = await options.getJob(jobId);
    options.onStatus?.(status);
    if (status.status === 'done' || status.status === 'failed') return status;
    if (now() - started >= timeout) throw new PollTimeoutError('Analysis is taking too long');
    await sleep(interval);
  }
}
