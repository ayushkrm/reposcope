import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { sessionCookieOptions, signSession, statesMatch, verifySession } from './session';

const secret = 's'.repeat(32);

describe('signSession / verifySession', () => {
  it('round-trips the user id', () => {
    expect(verifySession(signSession(42, secret), secret)).toBe(42);
  });

  it('rejects a token signed with another secret', () => {
    expect(verifySession(signSession(42, 'o'.repeat(32)), secret)).toBeNull();
  });

  it('rejects an expired token', () => {
    const expired = jwt.sign({}, secret, { subject: '42', expiresIn: -10, algorithm: 'HS256' });
    expect(verifySession(expired, secret)).toBeNull();
  });

  it('rejects a token without a numeric subject', () => {
    const noSub = jwt.sign({ foo: 'bar' }, secret, { algorithm: 'HS256' });
    expect(verifySession(noSub, secret)).toBeNull();
  });

  it('rejects garbage', () => {
    expect(verifySession('not-a-jwt', secret)).toBeNull();
  });
});

describe('sessionCookieOptions', () => {
  it('is always httpOnly', () => {
    expect(sessionCookieOptions(true).httpOnly).toBe(true);
    expect(sessionCookieOptions(false).httpOnly).toBe(true);
  });

  it('uses Secure + SameSite=None in production and Lax locally', () => {
    expect(sessionCookieOptions(true)).toMatchObject({ secure: true, sameSite: 'none' });
    expect(sessionCookieOptions(false)).toMatchObject({ secure: false, sameSite: 'lax' });
  });
});

describe('statesMatch', () => {
  it('compares safely, including different lengths', () => {
    expect(statesMatch('abc', 'abc')).toBe(true);
    expect(statesMatch('abc', 'abd')).toBe(false);
    expect(statesMatch('abc', 'abcd')).toBe(false);
  });
});
