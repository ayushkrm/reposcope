import 'dotenv/config';
import { refreshWatchlist } from '../analysis/refreshWatchlist';
import { createJobStore } from '../db/jobs';
import { createPool } from '../db/pool';
import { createRepoStore } from '../db/repos';
import { createSnapshotStore } from '../db/snapshots';
import { createWatchlistStore } from '../db/watchlist';
import { parseQueueEnv } from '../env';
import { createAnalyzeQueue, createRedis, requireRedisUrl } from '../queue/analyzeQueue';
import { createMemoryRateLimiter } from '../queue/rateLimiter';

// Runs the nightly watchlist refresh right now (npm run cron:watchlist). Needs the worker
// running to actually process the enqueued jobs.
async function main(): Promise<void> {
  const env = parseQueueEnv(process.env);
  const pool = createPool(env.DATABASE_URL);
  const redis = createRedis(requireRedisUrl(env.REDIS_URL, 'cron:watchlist'));
  const queue = createAnalyzeQueue(redis);
  try {
    const result = await refreshWatchlist({
      repos: createRepoStore(pool),
      snapshots: createSnapshotStore(pool),
      jobs: createJobStore(pool),
      watchlist: createWatchlistStore(pool),
      queue,
      rateLimiter: createMemoryRateLimiter({ limit: 1, windowSeconds: 3600 }),
    });
    console.log(`[cron] ${result.queued} queued, ${result.failed} failed`);
  } finally {
    await queue.close();
    await redis.quit();
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
