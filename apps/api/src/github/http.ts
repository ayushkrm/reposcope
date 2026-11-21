import { z } from 'zod';

const API_BASE = 'https://api.github.com';

// GitHub GraphQL returns 200 with an `errors` array for failures like "repo not found".
const GraphqlEnvelopeSchema = z.object({
  data: z.unknown().optional(),
  errors: z.array(z.object({ type: z.string().optional(), message: z.string() })).optional(),
});

interface SendInit {
  method: 'GET' | 'POST';
  headers: Record<string, string>;
  body?: string;
}

export class GithubNotFoundError extends Error {}

/** Thrown when waiting for the rate limit would take too long; the job queue retries later. */
export class GithubRateLimitError extends Error {
  constructor(
    message: string,
    readonly resetAt: Date,
  ) {
    super(message);
  }
}

export interface EtagEntry {
  etag: string;
  body: unknown;
}

export interface EtagCache {
  get(key: string): EtagEntry | undefined;
  set(key: string, entry: EtagEntry): void;
}

/** Small bounded cache. 304 responses don't count against the REST rate limit. */
export class MemoryEtagCache implements EtagCache {
  private readonly entries = new Map<string, EtagEntry>();

  constructor(private readonly maxEntries = 500) {}

  get(key: string): EtagEntry | undefined {
    return this.entries.get(key);
  }

  set(key: string, entry: EtagEntry): void {
    this.entries.delete(key);
    this.entries.set(key, entry);
    // Map keeps insertion order, so the first key is the oldest.
    if (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
  }
}

/** One cache per process so repeated analyses of the same repo reuse ETags. */
export const sharedEtagCache = new MemoryEtagCache();

type RateResource = 'core' | 'graphql' | 'search';

/**
 * How long to pause before the next call. When the remaining budget is low we spread the
 * remaining calls evenly until the reset instead of burning them and stalling for an hour.
 */
export function computeBackoffMs(
  remaining: number,
  resetAtMs: number,
  nowMs: number,
  lowThreshold: number,
): number {
  const untilReset = Math.max(0, resetAtMs - nowMs);
  if (remaining <= 0) return untilReset;
  if (remaining > lowThreshold) return 0;
  return Math.ceil(untilReset / remaining);
}

export interface GithubHttpOptions {
  token: string;
  fetchImpl?: typeof fetch;
  etagCache?: EtagCache;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  /** Start pacing requests when fewer than this many calls remain. */
  lowRemainingThreshold?: number;
  /** Longer waits throw GithubRateLimitError instead of blocking the worker. */
  maxWaitMs?: number;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function headerNumber(headers: Headers, name: string): number | null {
  const value = headers.get(name);
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export class GithubHttp {
  private readonly fetchImpl: typeof fetch;
  private readonly etagCache: EtagCache;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;
  private readonly lowThreshold: number;
  private readonly maxWaitMs: number;
  private readonly pausedUntil = new Map<RateResource, number>();

  constructor(private readonly options: GithubHttpOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.etagCache = options.etagCache ?? sharedEtagCache;
    this.sleep = options.sleep ?? defaultSleep;
    this.now = options.now ?? Date.now;
    this.lowThreshold = options.lowRemainingThreshold ?? 100;
    this.maxWaitMs = options.maxWaitMs ?? 60_000;
  }

  async rest<T>(path: string, schema: z.ZodType<T>): Promise<T> {
    const url = `${API_BASE}${path}`;
    const cached = this.etagCache.get(url);
    const headers: Record<string, string> = cached ? { 'If-None-Match': cached.etag } : {};

    const resource: RateResource = path.startsWith('/search/') ? 'search' : 'core';
    const res = await this.send(resource, url, { method: 'GET', headers });

    if (res.status === 304 && cached) return schema.parse(cached.body);
    if (res.status === 404) throw new GithubNotFoundError(`GitHub resource not found: ${path}`);
    if (!res.ok) throw new Error(`GitHub GET ${path} failed with HTTP ${res.status}`);

    const body: unknown = await res.json();
    const etag = res.headers.get('etag');
    if (etag) this.etagCache.set(url, { etag, body });
    return schema.parse(body);
  }

  // GraphQL has no ETag support, so these calls are always fresh.
  async graphql<T>(
    query: string,
    variables: Record<string, unknown>,
    schema: z.ZodType<T>,
  ): Promise<T> {
    const res = await this.send('graphql', `${API_BASE}/graphql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
    });
    if (!res.ok) throw new Error(`GitHub GraphQL failed with HTTP ${res.status}`);

    const body = GraphqlEnvelopeSchema.parse(await res.json());
    if (body.errors?.length) {
      if (body.errors.some((e) => e.type === 'NOT_FOUND')) {
        throw new GithubNotFoundError(body.errors.map((e) => e.message).join('; '));
      }
      throw new Error(`GitHub GraphQL error: ${body.errors.map((e) => e.message).join('; ')}`);
    }
    return schema.parse(body.data);
  }

  private async waitIfPaused(resource: RateResource): Promise<void> {
    const until = this.pausedUntil.get(resource) ?? 0;
    const wait = until - this.now();
    if (wait <= 0) return;
    if (wait > this.maxWaitMs) {
      throw new GithubRateLimitError(`GitHub ${resource} rate limit is low`, new Date(until));
    }
    await this.sleep(wait);
  }

  private async send(resource: RateResource, url: string, init: SendInit): Promise<Response> {
    // At most one retry, and only for an explicit rate-limit response.
    for (let attempt = 0; attempt < 2; attempt++) {
      await this.waitIfPaused(resource);

      const res = await this.fetchImpl(url, {
        ...init,
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${this.options.token}`,
          'User-Agent': 'RepoScope',
          'X-GitHub-Api-Version': '2022-11-28',
          ...init.headers,
        },
      });

      const remaining = headerNumber(res.headers, 'x-ratelimit-remaining');
      const resetSec = headerNumber(res.headers, 'x-ratelimit-reset');
      const retryAfterSec = headerNumber(res.headers, 'retry-after');
      const now = this.now();

      if (remaining !== null && resetSec !== null) {
        const backoff = computeBackoffMs(remaining, resetSec * 1000, now, this.lowThreshold);
        if (backoff > 0) this.pausedUntil.set(resource, now + backoff);
      }

      const rateLimited =
        (res.status === 403 || res.status === 429) && (remaining === 0 || retryAfterSec !== null);
      if (!rateLimited) return res;

      const waitMs =
        retryAfterSec !== null ? retryAfterSec * 1000 : Math.max(0, (resetSec ?? 0) * 1000 - now);
      if (attempt === 1 || waitMs > this.maxWaitMs) {
        throw new GithubRateLimitError('GitHub rate limit exceeded', new Date(now + waitMs));
      }
      this.pausedUntil.set(resource, now + waitMs);
    }
    // The loop always returns or throws; this satisfies the compiler.
    throw new Error('unreachable');
  }
}
