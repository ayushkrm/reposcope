import 'dotenv/config';
import { Worker } from 'bullmq';
import cron from 'node-cron';
import { refreshWatchlist } from './analysis/refreshWatchlist';
import { createProcessDeps, describeLlm, runAnalyzeJob } from './analysis/runtime';
import { createJobStore } from './db/jobs';
import { createPool } from './db/pool';
import { createRepoStore } from './db/repos';
import { createSnapshotStore } from './db/snapshots';
import { createWatchlistStore } from './db/watchlist';
import { parseWorkerEnv } from './env';
import {
  ANALYZE_QUEUE,
  AnalyzeJobDataSchema,
  createAnalyzeQueue,
  createRedis,
} from './queue/analyzeQueue';
import { createRedisRateLimiter } from './queue/rateLimiter';
import { createUserStore } from './users/store';

const env = parseWorkerEnv(process.env);
if (!env.REDIS_URL) {
  // Without Redis there is no queue to consume: the API runs analyses itself instead.
  throw new Error(
    'REDIS_URL is required for the standalone worker. Without Redis, run only the API: it processes analyses in-process.',
  );
}
const pool = createPool(env.DATABASE_URL);
const redis = createRedis(env.REDIS_URL);

const stores = {
  repos: createRepoStore(pool),
  snapshots: createSnapshotStore(pool),
  jobs: createJobStore(pool),
  users: createUserStore(pool),
  watchlist: createWatchlistStore(pool),
};

const processDeps = createProcessDeps(env, stores);

const worker = new Worker(
  ANALYZE_QUEUE,
  async (job) => {
    const data = AnalyzeJobDataSchema.parse(job.data);
    return runAnalyzeJob(processDeps, data);
  },
  { connection: redis, concurrency: env.WORKER_CONCURRENCY },
);

// BullMQ retries thrown errors. Only after the last attempt do we record the failure.
worker.on('failed', (job, err) => {
  if (!job) return;
  const parsed = AnalyzeJobDataSchema.safeParse(job.data);
  const attempts = job.opts.attempts ?? 1;
  console.error(`[worker] attempt ${job.attemptsMade}/${attempts} failed:`, err.message);
  if (parsed.success && job.attemptsMade >= attempts) {
    stores.jobs.markFailed(parsed.data.jobId, err.message, null).catch((dbErr: unknown) => {
      console.error('[worker] could not mark job failed', dbErr);
    });
  }
});

// Nightly refresh of every watched repo, 02:00 UTC.
const queue = createAnalyzeQueue(redis);
const refreshDeps = {
  ...stores,
  queue,
  // System jobs are not rate limited (userId is null); this limiter is never hit.
  rateLimiter: createRedisRateLimiter(redis, { limit: 1, windowSeconds: 3600 }),
};
const cronTask = cron.schedule(
  '0 2 * * *',
  () => {
    refreshWatchlist(refreshDeps)
      .then((r) => console.log(`[cron] watchlist refresh: ${r.queued} queued, ${r.failed} failed`))
      .catch((err: unknown) => console.error('[cron] watchlist refresh failed', err));
  },
  { timezone: 'UTC' },
);

console.log(`[worker] listening on "${ANALYZE_QUEUE}" (${describeLlm(env)}); cron 02:00 UTC`);

async function shutdown(): Promise<void> {
  await cronTask.stop();
  // close() waits for in-flight jobs, so a deploy doesn't cut an analysis in half.
  await worker.close();
  await queue.close();
  await redis.quit();
  await pool.end();
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown());
process.on('SIGINT', () => void shutdown());
