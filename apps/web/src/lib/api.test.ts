import { describe, expect, it, vi } from 'vitest';
import { fetchMe, logout } from './api';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('fetchMe', () => {
  it('returns the user and sends cookies', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      jsonResponse({ id: 1, username: 'octocat', avatarUrl: null }),
    );
    await expect(fetchMe(fetchImpl)).resolves.toEqual({
      id: 1,
      username: 'octocat',
      avatarUrl: null,
    });
    expect(fetchImpl.mock.calls[0]?.[1]).toMatchObject({ credentials: 'include' });
  });

  it('returns null when logged out', async () => {
    await expect(fetchMe(async () => jsonResponse({ error: 'unauthorized' }, 401))).resolves.toBe(
      null,
    );
  });

  it('throws on server errors and malformed bodies', async () => {
    await expect(fetchMe(async () => jsonResponse({}, 500))).rejects.toThrow(/500/);
    await expect(fetchMe(async () => jsonResponse({ id: 'nope' }))).rejects.toThrow();
  });
});

describe('logout', () => {
  it('POSTs with credentials', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
    await logout(fetchImpl);
    expect(fetchImpl.mock.calls[0]?.[1]).toMatchObject({ method: 'POST', credentials: 'include' });
  });
});
