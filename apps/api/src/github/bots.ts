// Bots skew every human-centric metric (merge time, contributor share), so they're excluded.
const BOT_LOGINS = new Set(['dependabot', 'dependabot-preview', 'renovate', 'github-actions']);

export function isBotLogin(login: string | null | undefined): boolean {
  if (!login) return false;
  const normalized = login.toLowerCase();
  if (normalized.endsWith('[bot]')) return true;
  return BOT_LOGINS.has(normalized);
}
