import { describe, expect, it } from 'vitest';
import { MeResponseSchema } from './user';

describe('MeResponseSchema', () => {
  it('accepts a user with or without an avatar', () => {
    expect(
      MeResponseSchema.safeParse({
        id: 1,
        username: 'octocat',
        avatarUrl: 'https://avatars.githubusercontent.com/u/1',
      }).success,
    ).toBe(true);
    expect(
      MeResponseSchema.safeParse({ id: 1, username: 'octocat', avatarUrl: null }).success,
    ).toBe(true);
  });

  it('strips unexpected fields so secrets cannot leak through it', () => {
    const parsed = MeResponseSchema.parse({
      id: 1,
      username: 'octocat',
      avatarUrl: null,
      githubToken: 'gho_secret',
    });
    expect(parsed).not.toHaveProperty('githubToken');
  });
});
