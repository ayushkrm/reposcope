import { describe, expect, it } from 'vitest';
import { renderBadge } from '../badge/renderBadge';
import { createMemoryRateLimiter, windowFor } from './rateLimiter';

describe('windowFor', () => {
  it('computes the bucket and seconds left in it', () => {
    expect(windowFor(3_600_000 * 5 + 600_000, 3600)).toEqual({
      bucket: 5,
      retryAfterSeconds: 3000,
    });
  });
});

describe('createMemoryRateLimiter', () => {
  it('allows up to the limit per key, then blocks until the next window', async () => {
    let now = 0;
    const limiter = createMemoryRateLimiter({ limit: 2, windowSeconds: 60 }, () => now);
    expect((await limiter.hit('u1')).allowed).toBe(true);
    expect((await limiter.hit('u1')).allowed).toBe(true);
    expect((await limiter.hit('u1')).allowed).toBe(false);
    expect((await limiter.hit('u2')).allowed).toBe(true); // other users unaffected
    now = 61_000;
    expect((await limiter.hit('u1')).allowed).toBe(true);
  });
});

describe('renderBadge', () => {
  it('shows the score with its band color', () => {
    const svg = renderBadge(85);
    expect(svg).toContain('85/100');
    expect(svg).toContain('#2ea44f');
  });

  it('escapes the label', () => {
    expect(renderBadge(null, '<x>&')).toContain('&lt;x&gt;&amp;');
  });
});
