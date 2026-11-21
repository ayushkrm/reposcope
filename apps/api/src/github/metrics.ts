import { COMMIT_WEEKS } from '@reposcope/shared';
import { isBotLogin } from './bots';
import type { RawCommit, RawItem, RawPr } from './raw';

// Pure functions only: each turns raw data into one fact. No scoring, no thresholds.

const HOUR_MS = 3_600_000;
const WEEK_MS = 7 * 24 * HOUR_MS;

// Associations GitHub gives people with write/maintain rights.
const MAINTAINER_ASSOCIATIONS = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

export function isMaintainer(association: string): boolean {
  return MAINTAINER_ASSOCIATIONS.has(association);
}

export function isBotCommit(commit: RawCommit): boolean {
  return isBotLogin(commit.authorLogin) || isBotLogin(commit.authorName);
}

export function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

// Medians, not means: one PR open for a year shouldn't dominate the picture.
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? null;
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

export function ratio(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : round(numerator / denominator, 3);
}

export function hoursBetween(startIso: string, endIso: string): number {
  return (Date.parse(endIso) - Date.parse(startIso)) / HOUR_MS;
}

export function medianPrMergeHours(prs: RawPr[]): number | null {
  const durations = prs.flatMap((pr) =>
    pr.mergedAt ? [hoursBetween(pr.createdAt, pr.mergedAt)] : [],
  );
  const result = median(durations);
  return result === null ? null : round(result);
}

/** Hours until someone with maintainer rights (not the author, not a bot) first replied. */
export function firstMaintainerResponseHours(item: RawItem): number | null {
  const created = Date.parse(item.createdAt);
  const times = item.responses
    .filter(
      (r) =>
        !r.authorIsBot &&
        isMaintainer(r.association) &&
        r.authorLogin !== null &&
        r.authorLogin !== item.authorLogin &&
        Date.parse(r.createdAt) >= created,
    )
    .map((r) => Date.parse(r.createdAt));
  if (times.length === 0) return null;
  return (Math.min(...times) - created) / HOUR_MS;
}

/**
 * Only items opened by non-maintainers count: maintainers don't wait for themselves.
 * Returns the median over items that got a reply, plus the share that got one at all.
 */
export function maintainerResponsiveness(items: RawItem[]): {
  medianHours: number | null;
  responseRate: number | null;
} {
  const eligible = items.filter((item) => !isMaintainer(item.association));
  const hours = eligible.map(firstMaintainerResponseHours).filter((h): h is number => h !== null);
  const med = median(hours);
  return {
    medianHours: med === null ? null : round(med),
    responseRate: ratio(hours.length, eligible.length),
  };
}

export function issueCloseRatio(issues: RawItem[]): number | null {
  return ratio(issues.filter((i) => i.closedAt !== null).length, issues.length);
}

/** Commit counts per week, oldest week first, ending at `nowMs`. */
export function weeklyCommitCounts(
  commits: RawCommit[],
  nowMs: number,
  weeks = COMMIT_WEEKS,
): number[] {
  const buckets = new Array<number>(weeks).fill(0);
  for (const commit of commits) {
    const age = nowMs - Date.parse(commit.committedDate);
    if (age < 0) continue;
    const weeksAgo = Math.floor(age / WEEK_MS);
    if (weeksAgo >= weeks) continue;
    const index = weeks - 1 - weeksAgo;
    buckets[index] = (buckets[index] ?? 0) + 1;
  }
  return buckets;
}

/** Share of commits by the single most active author (bus-factor signal). */
export function topContributorCommitShare(commits: RawCommit[]): number | null {
  const perAuthor = new Map<string, number>();
  for (const commit of commits) {
    const key = (commit.authorLogin ?? commit.authorName ?? 'unknown').toLowerCase();
    perAuthor.set(key, (perAuthor.get(key) ?? 0) + 1);
  }
  const top = Math.max(0, ...perAuthor.values());
  return ratio(top, commits.length);
}

/**
 * Of the first-time contributors in the window, the share whose first PR got merged.
 * Only each newcomer's earliest PR counts, so one prolific newcomer can't skew it.
 */
export function newContributorPrMergeRate(
  prs: RawPr[],
  newContributorLogins: ReadonlySet<string>,
): number | null {
  const firstPrByAuthor = new Map<string, RawPr>();
  for (const pr of prs) {
    const login = pr.authorLogin?.toLowerCase();
    if (!login || !newContributorLogins.has(login)) continue;
    const existing = firstPrByAuthor.get(login);
    if (!existing || pr.createdAt < existing.createdAt) firstPrByAuthor.set(login, pr);
  }
  const firstPrs = [...firstPrByAuthor.values()];
  return ratio(firstPrs.filter((pr) => pr.mergedAt !== null).length, firstPrs.length);
}
