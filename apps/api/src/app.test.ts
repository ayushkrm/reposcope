import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { HealthResponseSchema } from '@reposcope/shared';
import { createApp } from './app';
import { makeTestDeps } from './test/fakes';

describe('GET /health', () => {
  it('returns 200 with a body matching the shared schema', async () => {
    const res = await request(createApp(makeTestDeps())).get('/health');

    expect(res.status).toBe(200);
    // Parse instead of reading res.body directly: supertest types the body loosely.
    const parsed = HealthResponseSchema.parse(res.body);
    expect(parsed.status).toBe('ok');
    expect(parsed.service).toBe('api');
  });

  it('returns 404 for unknown routes', async () => {
    const res = await request(createApp(makeTestDeps())).get('/does-not-exist');
    expect(res.status).toBe(404);
  });
});

describe('CORS', () => {
  it('allows the web origin with credentials', async () => {
    const res = await request(createApp(makeTestDeps()))
      .get('/health')
      .set('Origin', 'http://localhost:3000');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('does not allow other origins', async () => {
    const res = await request(createApp(makeTestDeps()))
      .get('/health')
      .set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).not.toBe('https://evil.example');
  });
});
