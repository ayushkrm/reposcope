import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { z } from 'zod';

export const ANALYZE_QUEUE = 'analyze-repo';

export const AnalyzeJobDataSchema = z.object({
  /** Our jobs.id row; the BullMQ job is only the transport. */
  jobId: z.number().int(),
  repoId: z.number().int(),
  owner: z.string(),
  name: z.string(),
  /** Null for cron refreshes; the worker then uses the server's fallback token. */
  userId: z.number().int().nullable(),
});
export type AnalyzeJobData = z.infer<typeof AnalyzeJobDataSchema>;

export interface AnalyzeQueue {
  enqueue(data: AnalyzeJobData): Promise<void>;
}

// GitHub hiccups and rate limits are usually transient, so retry with growing gaps.
export const ANALYZE_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 15_000 },
  removeOnComplete: 1000,
  removeOnFail: 1000,
} as const;

/** For CLI scripts that hand jobs to the standalone worker, which only exists with Redis. */
export function requireRedisUrl(url: string | undefined, script: string): string {
  if (url) return url;
  throw new Error(
    `${script} needs REDIS_URL (it hands jobs to the worker). Without Redis, the API runs ` +
      'analyses itself: trigger the refresh with POST /internal/refresh-watchlist instead.',
  );
}

/** BullMQ needs maxRetriesPerRequest: null so blocking commands aren't cut off. */
export function createRedis(url: string): Redis {
  return new Redis(url, { maxRetriesPerRequest: null });
}

export function createAnalyzeQueue(connection: Redis): AnalyzeQueue & { close(): Promise<void> } {
  const queue = new Queue<AnalyzeJobData>(ANALYZE_QUEUE, { connection });
  return {
    async enqueue(data) {
      // Stable BullMQ id: enqueueing the same DB job twice is a no-op.
      await queue.add('analyze', data, { ...ANALYZE_JOB_OPTIONS, jobId: `job-${data.jobId}` });
    },
    close: () => queue.close(),
  };
}
