import { z } from 'zod';

export interface GithubUser {
  id: number;
  login: string;
  avatarUrl: string | null;
}

export interface GithubOAuthClient {
  exchangeCode(code: string): Promise<string>;
  fetchUser(accessToken: string): Promise<GithubUser>;
}

export interface GithubOAuthConfig {
  clientId: string;
  clientSecret: string;
  callbackUrl: string;
}

// read:user is enough for login. Public repo data needs no scope; we keep the token so later
// GitHub API calls run under the user's own rate limit instead of one shared app limit.
const OAUTH_SCOPE = 'read:user';

export function buildAuthorizeUrl(
  config: Pick<GithubOAuthConfig, 'clientId' | 'callbackUrl'>,
  state: string,
): string {
  const url = new URL('https://github.com/login/oauth/authorize');
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('redirect_uri', config.callbackUrl);
  url.searchParams.set('scope', OAUTH_SCOPE);
  url.searchParams.set('state', state);
  return url.toString();
}

// GitHub answers 200 even when the exchange fails, so we have to read the body.
const TokenResponseSchema = z.union([
  z.object({ access_token: z.string().min(1) }),
  z.object({ error: z.string(), error_description: z.string().optional() }),
]);

const GithubUserSchema = z.object({
  id: z.number().int(),
  login: z.string().min(1),
  avatar_url: z.string().nullable(),
});

export function createGithubOAuthClient(
  config: GithubOAuthConfig,
  fetchImpl: typeof fetch = fetch,
): GithubOAuthClient {
  return {
    async exchangeCode(code) {
      const res = await fetchImpl('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          code,
          redirect_uri: config.callbackUrl,
        }),
      });
      if (!res.ok) throw new Error(`GitHub token exchange failed with HTTP ${res.status}`);

      const body = TokenResponseSchema.parse(await res.json());
      if ('error' in body) {
        throw new Error(`GitHub token exchange failed: ${body.error_description ?? body.error}`);
      }
      return body.access_token;
    },

    async fetchUser(accessToken) {
      const res = await fetchImpl('https://api.github.com/user', {
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${accessToken}`,
          'User-Agent': 'RepoScope',
          'X-GitHub-Api-Version': '2022-11-28',
        },
      });
      if (!res.ok) throw new Error(`GitHub /user failed with HTTP ${res.status}`);

      const user = GithubUserSchema.parse(await res.json());
      return { id: user.id, login: user.login, avatarUrl: user.avatar_url };
    },
  };
}
