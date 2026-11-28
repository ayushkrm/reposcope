import { describe, expect, it, vi } from 'vitest';
import type { AnalyzeJobData } from './analyzeQueue';
import { createInlineQueue } from './inlineQueue';

const job = (jobId: number): AnalyzeJobData => ({
  jobId,
  repoId: jobId,
  owner: 'acme',
  name: `repo${jobId}`,
  userId: null,
});

function setup(handler: (data: AnalyzeJobData) => Promise<unknown>, concurrency = 2) {
  const onFinalFailure = vi.fn(async () => {});
  const sleep = vi.fn(async () => {});
  const queue = createInlineQueue({
    handler,
    onFinalFailure,
    concurrency,
    attempts: 3,
    backoffMs: 100,
    sleep,
  });
  return { queue, onFinalFailure, sleep };
}

describe('createInlineQueue', () => {
  it('runs every job', async () => {
    const done: number[] = [];
    const { queue } = setup(async (data) => {
      done.push(data.jobId);
    });
    await queue.enqueue(job(1));
    await queue.enqueue(job(2));
    await queue.enqueue(job(3));
    await queue.idle();
    expect(done.sort()).toEqual([1, 2, 3]);
  });

  it('never runs more than `concurrency` jobs at once', async () => {
    let active = 0;
    let peak = 0;
    const { queue } = setup(async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active--;
    }, 2);
    for (let i = 1; i <= 6; i++) await queue.enqueue(job(i));
    await queue.idle();
    expect(peak).toBe(2);
  });

  it('ignores a duplicate of a job that is still waiting or running', async () => {
    const handler = vi.fn(async () => {});
    const { queue } = setup(handler, 1);
    await queue.enqueue(job(1));
    await queue.enqueue(job(1));
    await queue.idle();
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('retries with exponential backoff, then succeeds', async () => {
    const handler = vi
      .fn<(data: AnalyzeJobData) => Promise<unknown>>()
      .mockRejectedValueOnce(new Error('GitHub 502'))
      .mockRejectedValueOnce(new Error('GitHub 502'))
      .mockResolvedValueOnce(undefined);
    const { queue, onFinalFailure, sleep } = setup(handler);
    await queue.enqueue(job(1));
    await queue.idle();
    expect(handler).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls).toEqual([[100], [200]]);
    expect(onFinalFailure).not.toHaveBeenCalled();
  });

  it('reports the final failure after the last attempt', async () => {
    const { queue, onFinalFailure } = setup(async () => {
      throw new Error('still down');
    });
    await queue.enqueue(job(7));
    await queue.idle();
    expect(onFinalFailure).toHaveBeenCalledWith(
      job(7),
      expect.objectContaining({ message: 'still down' }),
    );
  });

  it('tracks each job from enqueue until it finishes, including time spent waiting', async () => {
    const tracked: Promise<unknown>[] = [];
    const queue = createInlineQueue({
      handler: () => new Promise((resolve) => setTimeout(resolve, 5)),
      onFinalFailure: async () => {},
      concurrency: 1,
      attempts: 1,
      backoffMs: 0,
      track: (task) => tracked.push(task),
    });
    await queue.enqueue(job(1));
    await queue.enqueue(job(2)); // waits behind job 1, but is tracked immediately
    expect(tracked).toHaveLength(2);
    await Promise.all(tracked);
    await queue.idle();
  });

  it('rejects new jobs after close() and waits for running ones', async () => {
    let finished = false;
    const { queue } = setup(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      finished = true;
    });
    await queue.enqueue(job(1));
    await queue.close();
    expect(finished).toBe(true);
    await expect(queue.enqueue(job(2))).rejects.toThrow(/shutting down/);
  });
});
