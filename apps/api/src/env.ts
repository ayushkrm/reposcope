import { z } from 'zod';
import { DEFAULT_MODELS, LLM_PROVIDERS } from './llm/providers';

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
  /**
   * Optional. Set: BullMQ queue + separate worker. Unset: the API runs analyses in-process
   * (single instance, e.g. a free host) and needs the worker's LLM settings too.
   */
  REDIS_URL: z.string().min(1).optional(),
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
  /** Enables POST /internal/refresh-watchlist for an external scheduler. */
  CRON_SECRET: z.string().min(32, 'must be at least 32 characters').optional(),
});

const WorkerEnvSchema = QueueEnvSchema.extend({
  LLM_PROVIDER: z.enum(LLM_PROVIDERS).default('anthropic'),
  /** Defaults to the provider's entry in DEFAULT_MODELS. */
  LLM_MODEL: z.string().min(1).optional(),
  LLM_API_KEY: z.string().min(1, 'is required'),
  /** Optional second provider, used when the primary one errors out. */
  LLM_FALLBACK_PROVIDER: z.enum(LLM_PROVIDERS).optional(),
  LLM_FALLBACK_MODEL: z.string().min(1).optional(),
  LLM_FALLBACK_API_KEY: z.string().min(1).optional(),
  /** Used for cron/demo jobs that have no user token. Optional but recommended. */
  GITHUB_FALLBACK_TOKEN: z.string().min(1).optional(),
  WORKER_CONCURRENCY: z.coerce.number().int().positive().default(2),
})
  .refine((env) => !env.LLM_FALLBACK_PROVIDER || env.LLM_FALLBACK_API_KEY, {
    message: 'is required when LLM_FALLBACK_PROVIDER is set',
    path: ['LLM_FALLBACK_API_KEY'],
  })
  .transform((env) => ({
    ...env,
    LLM_MODEL: env.LLM_MODEL ?? DEFAULT_MODELS[env.LLM_PROVIDER],
    LLM_FALLBACK_MODEL: env.LLM_FALLBACK_PROVIDER
      ? (env.LLM_FALLBACK_MODEL ?? DEFAULT_MODELS[env.LLM_FALLBACK_PROVIDER])
      : undefined,
  }));

export type DbEnv = z.infer<typeof DbEnvSchema>;
export type QueueEnv = z.infer<typeof QueueEnvSchema>;
export type Env = z.infer<typeof EnvSchema>;
export type WorkerEnv = z.infer<typeof WorkerEnvSchema>;

type EnvSource = Record<string, string | undefined>;

// Hosting dashboards often store a blank field as "". Treat that as unset, so optional settings
// (REDIS_URL, GITHUB_FALLBACK_TOKEN, ...) can be left empty and required ones still report "Required".
function withoutBlanks(source: EnvSource): EnvSource {
  return Object.fromEntries(Object.entries(source).filter(([, value]) => value?.trim() !== ''));
}

function parseWith<T extends z.ZodTypeAny>(schema: T, source: EnvSource): z.infer<T> {
  const result = schema.safeParse(withoutBlanks(source));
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
