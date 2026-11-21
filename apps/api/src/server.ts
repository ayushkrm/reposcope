import 'dotenv/config';
import { createApp } from './app';
import { createGithubOAuthClient } from './auth/github';
import { createJobStore } from './db/jobs';
import { createPool } from './db/pool';
import { createRepoStore } from './db/repos';
import { createSnapshotStore } from './db/snapshots';
import { createWatchlistStore } from './db/watchlist';
import { configFromEnv } from './deps';
import { parseEnv } from './env';
import { createAnalyzeQueue, createRedis } from './queue/analyzeQueue';
import { createRedisRateLimiter } from './queue/rateLimiter';
import { createUserStore } from './users/store';

const env = parseEnv(process.env);
const pool = createPool(env.DATABASE_URL);
const redis = createRedis(env.REDIS_URL);
const queue = createAnalyzeQueue(redis);

const app = createApp({
  config: configFromEnv(env),
  users: createUserStore(pool),
  github: createGithubOAuthClient({
    clientId: env.GITHUB_CLIENT_ID,
    clientSecret: env.GITHUB_CLIENT_SECRET,
    callbackUrl: env.GITHUB_CALLBACK_URL,
  }),
  repos: createRepoStore(pool),
  snapshots: createSnapshotStore(pool),
  jobs: createJobStore(pool),
  watchlist: createWatchlistStore(pool),
  queue,
  rateLimiter: createRedisRateLimiter(redis, {
    limit: env.ANALYZE_RATE_LIMIT_PER_HOUR,
    windowSeconds: 3600,
  }),
});

const server = app.listen(env.PORT, () => {
  console.log(`[api] listening on http://localhost:${env.PORT}`);
});

// Render/Railway send SIGTERM on deploy; finish in-flight requests, then close connections.
process.on('SIGTERM', () => {
  server.close(() => {
    Promise.allSettled([queue.close(), redis.quit(), pool.end()]).finally(() => process.exit(0));
  });
});
