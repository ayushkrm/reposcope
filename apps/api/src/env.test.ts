import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { parseDbEnv, parseEnv, parseWorkerEnv } from './env';

const validEnv = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  GITHUB_CLIENT_ID: 'id',
  GITHUB_CLIENT_SECRET: 'secret',
  JWT_SECRET: 'x'.repeat(32),
  TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
};

describe('parseDbEnv', () => {
  it('requires DATABASE_URL and defaults NODE_ENV', () => {
    expect(parseDbEnv({ DATABASE_URL: 'postgres://x' })).toEqual({
      NODE_ENV: 'development',
      DATABASE_URL: 'postgres://x',
    });
    expect(() => parseDbEnv({})).toThrow(/DATABASE_URL/);
  });
});

describe('parseEnv', () => {
  it('applies defaults for optional values', () => {
    const env = parseEnv(validEnv);
    expect(env.PORT).toBe(4000);
    expect(env.WEB_ORIGIN).toBe('http://localhost:3000');
    expect(env.GITHUB_CALLBACK_URL).toBe('http://localhost:4000/auth/github/callback');
  });

  it('coerces PORT from a string', () => {
    expect(parseEnv({ ...validEnv, PORT: '5050' }).PORT).toBe(5050);
  });

  it('rejects a short JWT secret', () => {
    expect(() => parseEnv({ ...validEnv, JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/);
  });

  it('rejects an encryption key that is not 32 bytes', () => {
    const badKey = randomBytes(16).toString('base64');
    expect(() => parseEnv({ ...validEnv, TOKEN_ENCRYPTION_KEY: badKey })).toThrow(
      /TOKEN_ENCRYPTION_KEY/,
    );
  });

  it('rejects an invalid NODE_ENV', () => {
    expect(() => parseEnv({ ...validEnv, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });
});

describe('parseWorkerEnv', () => {
  const workerEnv = {
    DATABASE_URL: validEnv.DATABASE_URL,
    TOKEN_ENCRYPTION_KEY: validEnv.TOKEN_ENCRYPTION_KEY,
    LLM_API_KEY: 'sk-test',
  };

  it('defaults provider, model and redis', () => {
    const env = parseWorkerEnv(workerEnv);
    expect(env.LLM_PROVIDER).toBe('anthropic');
    expect(env.LLM_MODEL).toBe('claude-opus-5-5');
    expect(env.REDIS_URL).toBe('redis://localhost:6379');
    expect(env.GITHUB_FALLBACK_TOKEN).toBeUndefined();
  });

  it('requires an LLM key and rejects unknown providers', () => {
    expect(() => parseWorkerEnv({ ...workerEnv, LLM_API_KEY: undefined })).toThrow(/LLM_API_KEY/);
    expect(() => parseWorkerEnv({ ...workerEnv, LLM_PROVIDER: 'other' })).toThrow(/LLM_PROVIDER/);
  });
});
