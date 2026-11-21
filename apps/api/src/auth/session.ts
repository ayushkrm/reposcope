import { timingSafeEqual } from 'node:crypto';
import type { CookieOptions } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';

export const SESSION_COOKIE = 'rs_session';
export const OAUTH_STATE_COOKIE = 'rs_oauth_state';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // long enough to finish the GitHub consent screen

const SessionPayloadSchema = z.object({ sub: z.string().regex(/^\d+$/) });

export function signSession(userId: number, secret: string): string {
  return jwt.sign({}, secret, {
    subject: String(userId),
    expiresIn: SESSION_TTL_SECONDS,
    algorithm: 'HS256',
  });
}

/** Returns the user id, or null for any invalid, expired or tampered token. */
export function verifySession(token: string, secret: string): number | null {
  try {
    // Pinning the algorithm blocks "alg: none" and algorithm-confusion attacks.
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
    const parsed = SessionPayloadSchema.safeParse(decoded);
    return parsed.success ? Number(parsed.data.sub) : null;
  } catch {
    return null;
  }
}

/**
 * In production the web (Vercel) and API (Render/Railway) live on different sites, so the
 * browser only sends the cookie on cross-site fetches with SameSite=None, which requires Secure.
 * Locally both run on localhost (same site), where Lax works over plain http.
 */
export function sessionCookieOptions(isProduction: boolean): CookieOptions {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS * 1000,
  };
}

/** Lax is enough here: the callback is a top-level GET navigation coming back from GitHub. */
export function oauthStateCookieOptions(isProduction: boolean): CookieOptions {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/auth',
    maxAge: OAUTH_STATE_TTL_MS,
  };
}

/** Constant-time compare so the CSRF state can't be guessed byte by byte via timing. */
export function statesMatch(received: string, expected: string): boolean {
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
