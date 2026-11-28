import 'dotenv/config';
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
import { parseEnv, parseWorkerEnv } from './env';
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

const env = parseEnv(process.env);
const pool = createPool(env.DATABASE_URL);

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

if (env.REDIS_URL) {
  // Queue mode: jobs go to Redis and a separate worker process (src/worker.ts) runs them.
  redis = createRedis(env.REDIS_URL);
  queue = createAnalyzeQueue(redis);
  rateLimiter = createRedisRateLimiter(redis, rateLimit);
} else {
  // In-process mode: no Redis, no worker. Fine for one instance (e.g. a free host).
  const workerEnv = parseWorkerEnv(process.env);
  const processDeps = createProcessDeps(workerEnv, stores);
  queue = createInlineQueue({
    handler: (data) => runAnalyzeJob(processDeps, data),
    onFinalFailure: (data, err) =>
      stores.jobs.markFailed(data.jobId, err instanceof Error ? err.message : String(err), null),
    concurrency: workerEnv.WORKER_CONCURRENCY,
    attempts: ANALYZE_JOB_OPTIONS.attempts,
    backoffMs: ANALYZE_JOB_OPTIONS.backoff.delay,
  });
  rateLimiter = createMemoryRateLimiter(rateLimit);
  // Jobs queued before a restart are gone from memory; fail them so clients stop polling.
  stores.jobs
    .failInFlight('Interrupted by a server restart. Please analyze again.')
    .then((count) => {
      if (count > 0) console.log(`[api] failed ${count} job(s) interrupted by the last restart`);
    })
    .catch((err: unknown) => console.error('[api] could not clean up interrupted jobs', err));
  console.log(`[api] no REDIS_URL: running analyses in-process (${describeLlm(workerEnv)})`);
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

const server = app.listen(env.PORT, () => {
  console.log(`[api] listening on http://localhost:${env.PORT}`);
});

// Render/Railway send SIGTERM on deploy; finish in-flight requests and jobs, then close.
process.on('SIGTERM', () => {
  server.close(() => {
    Promise.allSettled([queue.close(), redis?.quit(), pool.end()]).finally(() => process.exit(0));
  });
});
