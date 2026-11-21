import { z } from 'zod';

// Validate env once at startup so a bad deploy fails loudly instead of misbehaving later.

const base64Key32 = z.string().refine((value) => Buffer.from(value, 'base64').length === 32, {
  message: 'must be 32 random bytes, base64-encoded',
});

// Scripts (migrate, seed) only need the DB, so they don't require OAuth or LLM secrets.
const DbEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1, 'is required'),
});

// Shared by the API server and the worker.
const QueueEnvSchema = DbEnvSchema.extend({
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),
  TOKEN_ENCRYPTION_KEY: base64Key32,
});

const EnvSchema = QueueEnvSchema.extend({
  PORT: z.coerce.number().int().positive().default(4000),
  WEB_ORIGIN: z.string().url().default('http://localhost:3000'),
  GITHUB_CLIENT_ID: z.string().min(1, 'is required'),
  GITHUB_CLIENT_SECRET: z.string().min(1, 'is required'),
  GITHUB_CALLBACK_URL: z.string().url().default('http://localhost:4000/auth/github/callback'),
  // HS256 is only as strong as its secret; 32+ chars keeps brute force out of reach.
  JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
  ANALYZE_RATE_LIMIT_PER_HOUR: z.coerce.number().int().positive().default(10),
});

const WorkerEnvSchema = QueueEnvSchema.extend({
  LLM_PROVIDER: z.enum(['anthropic']).default('anthropic'),
  LLM_MODEL: z.string().min(1).default('claude-opus-5-5'),
  LLM_API_KEY: z.string().min(1, 'is required'),
  /** Used for cron/demo jobs that have no user token. Optional but recommended. */
  GITHUB_FALLBACK_TOKEN: z.string().min(1).optional(),
  WORKER_CONCURRENCY: z.coerce.number().int().positive().default(2),
});

export type DbEnv = z.infer<typeof DbEnvSchema>;
export type QueueEnv = z.infer<typeof QueueEnvSchema>;
export type Env = z.infer<typeof EnvSchema>;
export type WorkerEnv = z.infer<typeof WorkerEnvSchema>;

type EnvSource = Record<string, string | undefined>;

function parseWith<T extends z.ZodTypeAny>(schema: T, source: EnvSource): z.infer<T> {
  const result = schema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment variables: ${issues}`);
  }
  return result.data;
}

export const parseDbEnv = (source: EnvSource): DbEnv => parseWith(DbEnvSchema, source);
export const parseQueueEnv = (source: EnvSource): QueueEnv => parseWith(QueueEnvSchema, source);
export const parseEnv = (source: EnvSource): Env => parseWith(EnvSchema, source);
export const parseWorkerEnv = (source: EnvSource): WorkerEnv => parseWith(WorkerEnvSchema, source);
