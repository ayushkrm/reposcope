import { describe, expect, it } from 'vitest';
import { HealthResponseSchema } from './health';

describe('HealthResponseSchema', () => {
  it('accepts a valid health payload', () => {
    const result = HealthResponseSchema.safeParse({
      status: 'ok',
      service: 'api',
      uptimeSeconds: 12,
    });
    expect(result.success).toBe(true);
  });

  it('rejects a non-ok status', () => {
    const result = HealthResponseSchema.safeParse({
      status: 'down',
      service: 'api',
      uptimeSeconds: 12,
    });
    expect(result.success).toBe(false);
  });

  it('rejects negative uptime', () => {
    const result = HealthResponseSchema.safeParse({
      status: 'ok',
      service: 'api',
      uptimeSeconds: -1,
    });
    expect(result.success).toBe(false);
  });
});
