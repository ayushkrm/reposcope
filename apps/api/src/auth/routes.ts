import { randomBytes } from 'node:crypto';
import { Router, type Response } from 'express';
import { z } from 'zod';
import type { MeResponse } from '@reposcope/shared';
import type { AppDeps } from '../deps';
import { encryptSecret } from './crypto';
import { buildAuthorizeUrl } from './github';
import { getAuthUserId, readCookie, requireAuth } from './middleware';
import {
  OAUTH_STATE_COOKIE,
  SESSION_COOKIE,
  oauthStateCookieOptions,
  sessionCookieOptions,
  signSession,
  statesMatch,
} from './session';

// If the user cancels on GitHub we get ?error=access_denied instead, which fails this schema.
const CallbackQuerySchema = z.object({
  code: z.string().min(1),
  state: z.string().min(1),
});

export function createAuthRouter({ config, users, github }: AppDeps): Router {
  const router = Router();

  // Send the web app back home with a short reason code it can show; never leak details.
  const redirectWithError = (res: Response, reason: string): void => {
    const url = new URL(config.webOrigin);
    url.searchParams.set('authError', reason);
    res.redirect(url.toString());
  };

  router.get('/auth/github', (_req, res) => {
    // Random state tied to this browser via a cookie prevents login CSRF.
    const state = randomBytes(16).toString('hex');
    res.cookie(OAUTH_STATE_COOKIE, state, oauthStateCookieOptions(config.isProduction));
    res.redirect(buildAuthorizeUrl(config.github, state));
  });

  router.get('/auth/github/callback', async (req, res) => {
    const expectedState = readCookie(req, OAUTH_STATE_COOKIE);
    // One-time use: clear it whether or not this attempt succeeds.
    res.clearCookie(OAUTH_STATE_COOKIE, oauthStateCookieOptions(config.isProduction));

    const query = CallbackQuerySchema.safeParse(req.query);
    if (!query.success || !expectedState || !statesMatch(query.data.state, expectedState)) {
      redirectWithError(res, 'invalid_state');
      return;
    }

    try {
      const accessToken = await github.exchangeCode(query.data.code);
      const githubUser = await github.fetchUser(accessToken);
      const user = await users.upsertGithubUser({
        githubId: githubUser.id,
        username: githubUser.login,
        avatarUrl: githubUser.avatarUrl,
        encryptedToken: encryptSecret(accessToken, config.encryptionKey),
      });

      res.cookie(
        SESSION_COOKIE,
        signSession(user.id, config.jwtSecret),
        sessionCookieOptions(config.isProduction),
      );
      res.redirect(config.webOrigin);
    } catch (err) {
      console.error('[auth] GitHub callback failed', err);
      redirectWithError(res, 'github_failed');
    }
  });

  router.post('/auth/logout', (_req, res) => {
    // Options must match the ones used to set the cookie or the browser keeps it.
    res.clearCookie(SESSION_COOKIE, sessionCookieOptions(config.isProduction));
    res.status(204).end();
  });

  router.get('/me', requireAuth(config.jwtSecret), async (_req, res) => {
    const user = await users.findById(getAuthUserId(res));
    if (!user) {
      // Valid token but the user row is gone (deleted account): treat as logged out.
      res.status(401).json({ error: 'unauthorized' });
      return;
    }
    const body: MeResponse = { id: user.id, username: user.username, avatarUrl: user.avatarUrl };
    res.json(body);
  });

  return router;
}
