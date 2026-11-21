import { z } from 'zod';

export interface RepoSlug {
  owner: string;
  name: string;
}

// GitHub rules: owners are alphanumeric/hyphen (max 39), repos allow . _ - (max 100).
const OWNER_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,38})$/i;
const NAME_PATTERN = /^[a-z0-9._-]{1,100}$/i;

/**
 * Accepts "owner/name" or a github.com URL and returns a lowercase slug, or null if invalid.
 * Lowercase because GitHub treats owner/name case-insensitively and our DB keys on them.
 */
export function parseRepoSlug(input: string): RepoSlug | null {
  const value = input
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '');

  const parts = value.split('/');
  if (parts.length !== 2) return null;
  const [owner, name] = parts;
  if (!owner || !name || !OWNER_PATTERN.test(owner) || !NAME_PATTERN.test(name)) return null;
  if (name === '.' || name === '..') return null;
  return { owner: owner.toLowerCase(), name: name.toLowerCase() };
}

export function formatRepoSlug(slug: RepoSlug): string {
  return `${slug.owner}/${slug.name}`;
}

export const RepoSlugSchema = z.string().transform((value, ctx) => {
  const slug = parseRepoSlug(value);
  if (!slug) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Expected "owner/name"' });
    return z.NEVER;
  }
  return slug;
});
