import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { MeResponseSchema } from '@reposcope/shared';
import { createApp } from '../app';
import {
  FAKE_GITHUB_TOKEN,
  FAKE_GITHUB_USER,
  cookieValue,
  fakeGithubClient,
  getSetCookies,
  makeTestDeps,
} from '../test/fakes';
import { decryptSecret } from './crypto';
import { OAUTH_STATE_COOKIE, SESSION_COOKIE, signSession } from './session';

describe('GET /auth/github', () => {
  it('redirects to GitHub and sets a matching state cookie', async () => {
    const res = await request(createApp(makeTestDeps())).get('/auth/github');

    expect(res.status).toBe(302);
    const location = new URL(String(res.headers.location));
    expect(location.host).toBe('github.com');
    const state = location.searchParams.get('state');
    expect(state).toBeTruthy();

    const cookies = getSetCookies(res);
    expect(cookieValue(cookies, OAUTH_STATE_COOKIE)).toBe(state);
    expect(cookies.find((c) => c.startsWith(OAUTH_STATE_COOKIE))).toContain('HttpOnly');
  });
});

describe('GET /auth/github/callback', () => {
  it('logs the user in: stores an encrypted token, sets the session, redirects to web', async () => {
    const deps = makeTestDeps();
    const res = await request(createApp(deps))
      .get('/auth/github/callback?code=abc&state=s1')
      .set('Cookie', [`${OAUTH_STATE_COOKIE}=s1`]);

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('http://localhost:3000');

    const sessionCookie = getSetCookies(res).find((c) => c.startsWith(`${SESSION_COOKIE}=`));
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie).toContain('HttpOnly');

    const upsert = deps.users.upserts[0];
    expect(upsert?.githubId).toBe(FAKE_GITHUB_USER.id);
    expect(upsert?.encryptedToken).not.toContain(FAKE_GITHUB_TOKEN);
    expect(decryptSecret(upsert?.encryptedToken ?? '', deps.config.encryptionKey)).toBe(
      FAKE_GITHUB_TOKEN,
    );
  });

  it('rejects a mismatched state without logging in', async () => {
    const deps = makeTestDeps();
    const res = await request(createApp(deps))
      .get('/auth/github/callback?code=abc&state=attacker')
      .set('Cookie', [`${OAUTH_STATE_COOKIE}=s1`]);

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('http://localhost:3000/?authError=invalid_state');
    expect(cookieValue(getSetCookies(res), SESSION_COOKIE)).toBeUndefined();
    expect(deps.users.upserts).toHaveLength(0);
  });

  it('rejects a callback with no state cookie', async () => {
    const res = await request(createApp(makeTestDeps())).get(
      '/auth/github/callback?code=abc&state=s1',
    );
    expect(res.headers.location).toBe('http://localhost:3000/?authError=invalid_state');
  });

  it('redirects with an error when the user cancels on GitHub', async () => {
    const res = await request(createApp(makeTestDeps()))
      .get('/auth/github/callback?error=access_denied&state=s1')
      .set('Cookie', [`${OAUTH_STATE_COOKIE}=s1`]);
    expect(res.headers.location).toBe('http://localhost:3000/?authError=invalid_state');
  });

  it('redirects with an error when GitHub fails', async () => {
    const deps = makeTestDeps({
      github: fakeGithubClient({
        exchangeCode: async () => {
          throw new Error('bad code');
        },
      }),
    });
    const res = await request(createApp(deps))
      .get('/auth/github/callback?code=abc&state=s1')
      .set('Cookie', [`${OAUTH_STATE_COOKIE}=s1`]);
    expect(res.headers.location).toBe('http://localhost:3000/?authError=github_failed');
  });
});

describe('GET /me', () => {
  it('returns 401 without a session', async () => {
    const res = await request(createApp(makeTestDeps())).get('/me');
    expect(res.status).toBe(401);
  });

  it('returns 401 with a forged session', async () => {
    const res = await request(createApp(makeTestDeps()))
      .get('/me')
      .set('Cookie', [`${SESSION_COOKIE}=${signSession(1, 'w'.repeat(32))}`]);
    expect(res.status).toBe(401);
  });

  it('returns the current user for a valid session', async () => {
    const deps = makeTestDeps();
    const user = await deps.users.upsertGithubUser({
      githubId: 1,
      username: 'octocat',
      avatarUrl: null,
      encryptedToken: 'v1:x:y:z',
    });
    const res = await request(createApp(deps))
      .get('/me')
      .set('Cookie', [`${SESSION_COOKIE}=${signSession(user.id, deps.config.jwtSecret)}`]);

    expect(res.status).toBe(200);
    expect(MeResponseSchema.parse(res.body)).toEqual({
      id: user.id,
      username: 'octocat',
      avatarUrl: null,
    });
  });

  it('returns 401 if the user no longer exists', async () => {
    const deps = makeTestDeps();
    const res = await request(createApp(deps))
      .get('/me')
      .set('Cookie', [`${SESSION_COOKIE}=${signSession(999, deps.config.jwtSecret)}`]);
    expect(res.status).toBe(401);
  });
});

describe('POST /auth/logout', () => {
  it('clears the session cookie', async () => {
    const res = await request(createApp(makeTestDeps())).post('/auth/logout');
    expect(res.status).toBe(204);
    const cleared = getSetCookies(res).find((c) => c.startsWith(`${SESSION_COOKIE}=`));
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/);
  });
});
