import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  GithubHttp,
  GithubNotFoundError,
  GithubRateLimitError,
  MemoryEtagCache,
  computeBackoffMs,
} from './http';

const NOW = 1_800_000_000_000;
const Schema = z.object({ value: z.number() });

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(status === 304 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

function client(fetchImpl: typeof fetch, sleep = vi.fn(async () => undefined)) {
  return {
    sleep,
    http: new GithubHttp({
      token: 't',
      fetchImpl,
      sleep,
      now: () => NOW,
      etagCache: new MemoryEtagCache(),
      lowRemainingThreshold: 100,
      maxWaitMs: 60_000,
    }),
  };
}

describe('computeBackoffMs', () => {
  it('does not wait while plenty of calls remain', () => {
    expect(computeBackoffMs(4000, NOW + 3_600_000, NOW, 100)).toBe(0);
  });

  it('spreads remaining calls until the reset when low', () => {
    expect(computeBackoffMs(10, NOW + 10_000, NOW, 100)).toBe(1000);
  });

  it('waits for the full reset when exhausted', () => {
    expect(computeBackoffMs(0, NOW + 5000, NOW, 100)).toBe(5000);
  });
});

describe('GithubHttp.rest', () => {
  it('sends If-None-Match and serves the cached body on 304', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json({ value: 1 }, 200, { etag: '"abc"' }))
      .mockResolvedValueOnce(json(null, 304));
    const { http } = client(fetchImpl);

    expect(await http.rest('/repos/a/b', Schema)).toEqual({ value: 1 });
    expect(await http.rest('/repos/a/b', Schema)).toEqual({ value: 1 });

    const secondHeaders = fetchImpl.mock.calls[1]?.[1]?.headers as Record<string, string>;
    expect(secondHeaders['If-None-Match']).toBe('"abc"');
  });

  it('throws GithubNotFoundError on 404', async () => {
    const { http } = client(async () => json({ message: 'Not Found' }, 404));
    await expect(http.rest('/repos/a/missing', Schema)).rejects.toBeInstanceOf(GithubNotFoundError);
  });

  it('paces the next call when remaining is low', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      json({ value: 1 }, 200, {
        'x-ratelimit-remaining': '10',
        'x-ratelimit-reset': String((NOW + 10_000) / 1000),
      }),
    );
    const { http, sleep } = client(fetchImpl);
    await http.rest('/repos/a/b', Schema);
    await http.rest('/repos/a/c', Schema);
    expect(sleep).toHaveBeenCalledWith(1000);
  });

  it('waits and retries once on a short rate-limit response', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json({}, 429, { 'retry-after': '2' }))
      .mockResolvedValueOnce(json({ value: 7 }));
    const { http, sleep } = client(fetchImpl);
    expect(await http.rest('/repos/a/b', Schema)).toEqual({ value: 7 });
    expect(sleep).toHaveBeenCalledWith(2000);
  });

  it('throws GithubRateLimitError when the wait is too long', async () => {
    const { http } = client(async () =>
      json({}, 403, {
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': String((NOW + 3_600_000) / 1000),
      }),
    );
    await expect(http.rest('/repos/a/b', Schema)).rejects.toBeInstanceOf(GithubRateLimitError);
  });
});

describe('GithubHttp.graphql', () => {
  it('maps NOT_FOUND errors', async () => {
    const { http } = client(async () =>
      json({ data: null, errors: [{ type: 'NOT_FOUND', message: 'Could not resolve' }] }),
    );
    await expect(http.graphql('query{}', {}, Schema)).rejects.toBeInstanceOf(GithubNotFoundError);
  });

  it('parses data with the given schema', async () => {
    const { http } = client(async () => json({ data: { value: 3 } }));
    await expect(http.graphql('query{}', {}, Schema)).resolves.toEqual({ value: 3 });
  });
});
