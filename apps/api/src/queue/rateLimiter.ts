import type { Redis } from 'ioredis';

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  hit(key: string): Promise<RateLimitResult>;
}

export interface RateLimitConfig {
  limit: number;
  windowSeconds: number;
}

/** Fixed window: simple, cheap, and good enough to stop one user draining the LLM budget. */
export function windowFor(nowMs: number, windowSeconds: number) {
  const nowSec = Math.floor(nowMs / 1000);
  return {
    bucket: Math.floor(nowSec / windowSeconds),
    retryAfterSeconds: windowSeconds - (nowSec % windowSeconds),
  };
}

export function createRedisRateLimiter(
  redis: Redis,
  { limit, windowSeconds }: RateLimitConfig,
  now: () => number = Date.now,
): RateLimiter {
  return {
    async hit(key) {
      const { bucket, retryAfterSeconds } = windowFor(now(), windowSeconds);
      const redisKey = `ratelimit:${key}:${bucket}`;
      // Redis is shared by api instances, so the limit holds across all of them.
      const count = await redis.incr(redisKey);
      if (count === 1) await redis.expire(redisKey, windowSeconds);
      return { allowed: count <= limit, retryAfterSeconds };
    },
  };
}

/** Same behavior in memory; used in tests. */
export function createMemoryRateLimiter(
  { limit, windowSeconds }: RateLimitConfig,
  now: () => number = Date.now,
): RateLimiter {
  // One entry per key, reset when its window rolls over, so memory stays bounded by user count.
  const windows = new Map<string, { bucket: number; count: number }>();
  return {
    async hit(key) {
      const { bucket, retryAfterSeconds } = windowFor(now(), windowSeconds);
      const current = windows.get(key);
      const count = current && current.bucket === bucket ? current.count + 1 : 1;
      windows.set(key, { bucket, count });
      return { allowed: count <= limit, retryAfterSeconds };
    },
  };
}
