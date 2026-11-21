import { describe, expect, it, vi } from 'vitest';
import type { JobStatusResponse } from '@reposcope/shared';
import { ApiError, analyzeRepo, badgeMarkdown, getRepoReport } from './api';
import { formatHours, formatPercent } from './format';
import { PollTimeoutError, pollJob } from './poll';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('pollJob', () => {
  it('reports each status and resolves when done', async () => {
    const statuses: JobStatusResponse[] = [
      { status: 'queued', snapshotId: null, error: null },
      { status: 'active', snapshotId: null, error: null },
      { status: 'done', snapshotId: 9, error: null },
    ];
    const getJob = vi.fn(
      async () => statuses.shift() ?? { status: 'failed' as const, snapshotId: null, error: 'x' },
    );
    const seen: string[] = [];
    const sleep = vi.fn(async () => undefined);

    const final = await pollJob(1, { getJob, sleep, onStatus: (s) => seen.push(s.status) });
    expect(final.snapshotId).toBe(9);
    expect(seen).toEqual(['queued', 'active', 'done']);
    expect(sleep).toHaveBeenCalledWith(2000);
  });

  it('times out on a stuck job', async () => {
    let t = 0;
    await expect(
      pollJob(1, {
        getJob: async () => ({ status: 'active', snapshotId: null, error: null }),
        sleep: async (ms) => {
          t += ms;
        },
        now: () => t,
        timeoutMs: 5000,
      }),
    ).rejects.toBeInstanceOf(PollTimeoutError);
  });
});

describe('api helpers', () => {
  it('turns API errors into ApiError with status and message', async () => {
    const fetchImpl = async () =>
      jsonResponse({ error: 'rate_limited', message: 'Slow down' }, 429);
    await expect(analyzeRepo('a/b', fetchImpl)).rejects.toMatchObject({
      status: 429,
      message: 'Slow down',
    });
    await expect(analyzeRepo('a/b', fetchImpl)).rejects.toBeInstanceOf(ApiError);
  });

  it('returns null for a repo that was never analyzed', async () => {
    const fetchImpl = async () => jsonResponse({ error: 'not_found' }, 404);
    await expect(getRepoReport({ owner: 'a', name: 'b' }, {}, fetchImpl)).resolves.toBeNull();
  });

  it('builds badge markdown linking to the share page', () => {
    expect(badgeMarkdown({ owner: 'a', name: 'b' })).toBe(
      '[![RepoScope health](http://localhost:4000/badge/a/b.svg)](http://localhost:3000/r/a/b)',
    );
  });
});

describe('formatters', () => {
  it('formats hours at different scales', () => {
    expect(formatHours(null)).toBe('—');
    expect(formatHours(0.5)).toBe('30 min');
    expect(formatHours(5.25)).toBe('5.3 h');
    expect(formatHours(72)).toBe('3 days');
  });

  it('formats ratios as percentages', () => {
    expect(formatPercent(0.756)).toBe('76%');
    expect(formatPercent(null)).toBe('—');
  });
});
