import type { Request, RequestHandler, Response } from 'express';
import { SESSION_COOKIE, verifySession } from './session';

/** cookie-parser types req.cookies loosely, so narrow it here instead of trusting it. */
export function readCookie(req: Request, name: string): string | undefined {
  const cookies: unknown = req.cookies;
  if (typeof cookies !== 'object' || cookies === null) return undefined;
  const value: unknown = (cookies as Record<string, unknown>)[name];
  return typeof value === 'string' ? value : undefined;
}

/** Rejects requests without a valid session cookie; otherwise stores the user id on res.locals. */
export function requireAuth(jwtSecret: string): RequestHandler {
  return (req, res, next) => {
    const token = readCookie(req, SESSION_COOKIE);
    const userId = token ? verifySession(token, jwtSecret) : null;
    if (userId === null) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }
    res.locals.userId = userId;
    next();
  };
}

/** Typed accessor for the id set by requireAuth. Throws if the route forgot the middleware. */
export function getAuthUserId(res: Response): number {
  const userId: unknown = res.locals.userId;
  if (typeof userId !== 'number') {
    throw new Error('getAuthUserId used on a route without requireAuth');
  }
  return userId;
}
