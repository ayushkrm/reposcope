import { describe, expect, it } from 'vitest';
import { buildAuthorizeUrl, createGithubOAuthClient } from './github';

const config = {
  clientId: 'cid',
  clientSecret: 'csecret',
  callbackUrl: 'http://localhost:4000/auth/github/callback',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('buildAuthorizeUrl', () => {
  it('includes client id, callback, scope and state', () => {
    const url = new URL(buildAuthorizeUrl(config, 'xyz'));
    expect(url.origin + url.pathname).toBe('https://github.com/login/oauth/authorize');
    expect(url.searchParams.get('client_id')).toBe('cid');
    expect(url.searchParams.get('redirect_uri')).toBe(config.callbackUrl);
    expect(url.searchParams.get('scope')).toBe('read:user');
    expect(url.searchParams.get('state')).toBe('xyz');
  });
});

describe('createGithubOAuthClient', () => {
  it('exchanges a code for an access token', async () => {
    const client = createGithubOAuthClient(config, async () =>
      jsonResponse({ access_token: 'gho_123', token_type: 'bearer', scope: 'read:user' }),
    );
    await expect(client.exchangeCode('code')).resolves.toBe('gho_123');
  });

  it('throws when GitHub returns an error body with HTTP 200', async () => {
    const client = createGithubOAuthClient(config, async () =>
      jsonResponse({ error: 'bad_verification_code', error_description: 'The code is invalid.' }),
    );
    await expect(client.exchangeCode('code')).rejects.toThrow(/code is invalid/);
  });

  it('maps the GitHub user payload', async () => {
    const client = createGithubOAuthClient(config, async () =>
      jsonResponse({ id: 1, login: 'octocat', avatar_url: 'https://a/1.png', extra: true }),
    );
    await expect(client.fetchUser('gho_123')).resolves.toEqual({
      id: 1,
      login: 'octocat',
      avatarUrl: 'https://a/1.png',
    });
  });

  it('throws on a non-2xx /user response', async () => {
    const client = createGithubOAuthClient(config, async () => jsonResponse({}, 401));
    await expect(client.fetchUser('bad')).rejects.toThrow(/401/);
  });
});
