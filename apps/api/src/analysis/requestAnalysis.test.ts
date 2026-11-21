import { describe, expect, it } from 'vitest';
import { createMemoryRateLimiter } from '../queue/rateLimiter';
import { fakeStores, makeJob, makeSnapshot, makeWatchedRepo } from '../test/fakes';
import { refreshWatchlist } from './refreshWatchlist';
import { CACHE_TTL_MS, requestAnalysis } from './requestAnalysis';

const NOW = Date.parse('2026-06-01T12:00:00Z');
const slug = { owner: 'acme', name: 'widget' };

function deps(limit = 5) {
  return {
    ...fakeStores(),
    rateLimiter: createMemoryRateLimiter({ limit, windowSeconds: 3600 }, () => NOW),
  };
}

describe('requestAnalysis', () => {
  it('returns a cached snapshot under 6 hours old', async () => {
    const d = deps();
    d.snapshots.latestForRepo.mockResolvedValue(
      makeSnapshot({ id: 77, takenAt: new Date(NOW - 3_600_000) }),
    );
    expect(await requestAnalysis(d, { slug, userId: 1, nowMs: NOW })).toEqual({
      kind: 'cached',
      snapshotId: 77,
    });
    expect(d.queue.enqueue).not.toHaveBeenCalled();
  });

  it('re-analyzes when the latest snapshot is stale or failed', async () => {
    const d = deps();
    d.snapshots.latestForRepo.mockResolvedValueOnce(
      makeSnapshot({ takenAt: new Date(NOW - CACHE_TTL_MS - 1) }),
    );
    expect((await requestAnalysis(d, { slug, userId: 1, nowMs: NOW })).kind).toBe('queued');

    d.snapshots.latestForRepo.mockResolvedValueOnce(
      makeSnapshot({ status: 'failed', takenAt: new Date(NOW) }),
    );
    expect((await requestAnalysis(d, { slug, userId: 1, nowMs: NOW })).kind).toBe('queued');
  });

  it('reuses an in-flight job instead of enqueueing a duplicate', async () => {
    const d = deps();
    d.jobs.findInFlightForRepo.mockResolvedValue(makeJob({ id: 33 }));
    expect(await requestAnalysis(d, { slug, userId: 1, nowMs: NOW })).toEqual({
      kind: 'queued',
      jobId: 33,
    });
    expect(d.jobs.create).not.toHaveBeenCalled();
  });

  it('creates a job row and enqueues it', async () => {
    const d = deps();
    const result = await requestAnalysis(d, { slug, userId: 1, nowMs: NOW });
    expect(result).toEqual({ kind: 'queued', jobId: 5 });
    expect(d.queue.enqueue).toHaveBeenCalledWith({
      jobId: 5,
      repoId: 1,
      owner: 'acme',
      name: 'widget',
      userId: 1,
    });
  });

  it('rate-limits users but not system jobs', async () => {
    const d = deps(1);
    expect((await requestAnalysis(d, { slug, userId: 1, nowMs: NOW })).kind).toBe('queued');
    expect((await requestAnalysis(d, { slug, userId: 1, nowMs: NOW })).kind).toBe('rate_limited');
    expect((await requestAnalysis(d, { slug, userId: null, nowMs: NOW })).kind).toBe('queued');
  });

  it('marks the job failed if enqueueing throws', async () => {
    const d = deps();
    d.queue.enqueue.mockRejectedValueOnce(new Error('redis down'));
    await expect(requestAnalysis(d, { slug, userId: 1, nowMs: NOW })).rejects.toThrow('redis down');
    expect(d.jobs.markFailed).toHaveBeenCalledWith(5, expect.any(String), null);
  });
});

describe('refreshWatchlist', () => {
  it('enqueues each watched repo once, bypassing the cache', async () => {
    const d = deps();
    d.watchlist.distinctRepos.mockResolvedValue([
      makeWatchedRepo({ id: 1 }),
      makeWatchedRepo({ id: 2, name: 'gadget' }),
    ]);
    d.snapshots.latestForRepo.mockResolvedValue(makeSnapshot({ takenAt: new Date() })); // fresh, but bypassed
    const result = await refreshWatchlist(d);
    expect(result).toEqual({ queued: 2, failed: 0 });
    expect(d.queue.enqueue).toHaveBeenCalledTimes(2);
  });

  it('skips repos with a job already in flight', async () => {
    const d = deps();
    d.watchlist.distinctRepos.mockResolvedValue([makeWatchedRepo()]);
    d.jobs.findInFlightForRepo.mockResolvedValue(makeJob());
    // An in-flight job still reports kind "queued", so nothing new is enqueued.
    await refreshWatchlist(d);
    expect(d.queue.enqueue).not.toHaveBeenCalled();
  });
});
