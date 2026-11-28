import type { Express } from 'express';
import type { Redis } from 'ioredis';
import { refreshWatchlist } from './analysis/refreshWatchlist';
import { createProcessDeps, describeLlm, runAnalyzeJob } from './analysis/runtime';
import { createApp } from './app';
import { createGithubOAuthClient } from './auth/github';
import { createJobStore } from './db/jobs';
import { createPool } from './db/pool';
import { createRepoStore } from './db/repos';
import { createSnapshotStore } from './db/snapshots';
import { createWatchlistStore } from './db/watchlist';
import { configFromEnv } from './deps';
import { parseEnv, parseWorkerEnv, type Env } from './env';
import {
  ANALYZE_JOB_OPTIONS,
  createAnalyzeQueue,
  createRedis,
  type AnalyzeQueue,
} from './queue/analyzeQueue';
import { createInlineQueue } from './queue/inlineQueue';
import {
  createMemoryRateLimiter,
  createRedisRateLimiter,
  type RateLimiter,
} from './queue/rateLimiter';
import { createUserStore } from './users/store';

/**
 * - redis: jobs go to BullMQ; a separate worker (src/worker.ts) runs them.
 * - inline: one long-running API process runs jobs itself (e.g. a free web service).
 * - serverless: like inline, but each job is kept alive with the platform's waitUntil, and
 *   retries are shorter so they fit inside one function invocation (e.g. Vercel).
 */
export type QueueMode = 'redis' | 'inline' | 'serverless';

export interface RuntimeOptions {
  /** Defaults to redis when REDIS_URL is set, otherwise inline. */
  mode?: QueueMode;
  /** serverless only: keeps a background job alive after the response (Vercel's waitUntil). */
  track?: (task: Promise<unknown>) => void;
}

export interface Runtime {
  app: Express;
  env: Env;
  mode: QueueMode;
  close(): Promise<void>;
}

type EnvSource = Record<string, string | undefined>;

// Serverless retries must finish inside the function's max duration (60s in vercel.json).
const SERVERLESS_JOB_OPTIONS = { attempts: 2, backoffMs: 5_000 };

export function createRuntime(source: EnvSource, options: RuntimeOptions = {}): Runtime {
  const env = parseEnv(source);
  const mode: QueueMode = options.mode ?? (env.REDIS_URL ? 'redis' : 'inline');
  // Serverless instances are many and short-lived; keep each one's share of DB connections small.
  const pool = createPool(env.DATABASE_URL, mode === 'serverless' ? 3 : 10);

  const stores = {
    users: createUserStore(pool),
    repos: createRepoStore(pool),
    snapshots: createSnapshotStore(pool),
    jobs: createJobStore(pool),
    watchlist: createWatchlistStore(pool),
  };

  const rateLimit = { limit: env.ANALYZE_RATE_LIMIT_PER_HOUR, windowSeconds: 3600 };
  let queue: AnalyzeQueue & { close(): Promise<void> };
  let rateLimiter: RateLimiter;
  let redis: Redis | null = null;

  if (mode === 'redis') {
    if (!env.REDIS_URL) throw new Error('REDIS_URL is required in redis mode');
    redis = createRedis(env.REDIS_URL);
    queue = createAnalyzeQueue(redis);
    rateLimiter = createRedisRateLimiter(redis, rateLimit);
  } else {
    const workerEnv = parseWorkerEnv(source);
    const processDeps = createProcessDeps(workerEnv, stores);
    const retry =
      mode === 'serverless'
        ? SERVERLESS_JOB_OPTIONS
        : { attempts: ANALYZE_JOB_OPTIONS.attempts, backoffMs: ANALYZE_JOB_OPTIONS.backoff.delay };
    queue = createInlineQueue({
      handler: (data) => runAnalyzeJob(processDeps, data),
      onFinalFailure: (data, err) =>
        stores.jobs.markFailed(data.jobId, err instanceof Error ? err.message : String(err), null),
      concurrency: workerEnv.WORKER_CONCURRENCY,
      ...retry,
      track: options.track,
    });
    // Per-instance memory. Exact for one process; approximate across serverless instances.
    rateLimiter = createMemoryRateLimiter(rateLimit);

    if (mode === 'inline') {
      // This process is the only job runner, so anything still in flight was cut off by a
      // restart. (Serverless can't do this: other instances may be running jobs right now.
      // There, GET /jobs/:id reports a job stuck past STALE_JOB_MS as failed instead.)
      stores.jobs
        .failInFlight('Interrupted by a server restart. Please analyze again.')
        .then((count) => {
          if (count > 0) console.log(`[api] failed ${count} job(s) interrupted by a restart`);
        })
        .catch((err: unknown) => console.error('[api] could not clean up interrupted jobs', err));
    }
    console.log(`[api] ${mode} mode: running analyses in-process (${describeLlm(workerEnv)})`);
  }

  const app = createApp({
    config: configFromEnv(env),
    ...stores,
    github: createGithubOAuthClient({
      clientId: env.GITHUB_CLIENT_ID,
      clientSecret: env.GITHUB_CLIENT_SECRET,
      callbackUrl: env.GITHUB_CALLBACK_URL,
    }),
    queue,
    rateLimiter,
    cron: env.CRON_SECRET
      ? {
          secret: env.CRON_SECRET,
          refreshWatchlist: () => refreshWatchlist({ ...stores, queue, rateLimiter }),
        }
      : undefined,
  });

  return {
    app,
    env,
    mode,
    async close() {
      await Promise.allSettled([queue.close(), redis?.quit(), pool.end()]);
    },
  };
}
