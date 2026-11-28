import 'dotenv/config';
import { requestAnalysis } from '../analysis/requestAnalysis';
import { createJobStore } from '../db/jobs';
import { createPool } from '../db/pool';
import { createRepoStore } from '../db/repos';
import { createSnapshotStore } from '../db/snapshots';
import { parseQueueEnv } from '../env';
import { createAnalyzeQueue, createRedis, requireRedisUrl } from '../queue/analyzeQueue';
import { createMemoryRateLimiter } from '../queue/rateLimiter';

// Pre-analyzes popular repos so a fresh demo has reports, trends and compare data without
// every visitor spending their own GitHub rate limit. Jobs run as system jobs, so the worker
// needs GITHUB_FALLBACK_TOKEN. Safe to re-run: fresh snapshots (<6h) are skipped.
const DEMO_REPOS = [
  'expressjs/express',
  'vercel/next.js',
  'facebook/react',
  'microsoft/typescript',
  'nodejs/node',
  'denoland/deno',
  'vitejs/vite',
  'tailwindlabs/tailwindcss',
  'prisma/prisma',
  'fastify/fastify',
];

async function main(): Promise<void> {
  const env = parseQueueEnv(process.env);
  const pool = createPool(env.DATABASE_URL);
  const redis = createRedis(requireRedisUrl(env.REDIS_URL, 'seed:demo'));
  const queue = createAnalyzeQueue(redis);
  const deps = {
    repos: createRepoStore(pool),
    snapshots: createSnapshotStore(pool),
    jobs: createJobStore(pool),
    queue,
    rateLimiter: createMemoryRateLimiter({ limit: 1, windowSeconds: 3600 }), // unused: userId is null
  };

  try {
    for (const full of DEMO_REPOS) {
      const [owner = '', name = ''] = full.split('/');
      const result = await requestAnalysis(deps, { slug: { owner, name }, userId: null });
      console.log(
        `[seed:demo] ${full}: ${result.kind === 'queued' ? `job ${result.jobId}` : result.kind}`,
      );
    }
    console.log('[seed:demo] Jobs queued. Keep the worker running until they finish.');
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
