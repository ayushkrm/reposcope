import {
  FACTS_WINDOW_DAYS,
  FactsSchema,
  MIN_ITEMS_FOR_ANALYSIS,
  type Facts,
} from '@reposcope/shared';
import {
  isBotCommit,
  isMaintainer,
  issueCloseRatio,
  maintainerResponsiveness,
  median,
  medianPrMergeHours,
  newContributorPrMergeRate,
  ratio,
  topContributorCommitShare,
  weeklyCommitCounts,
} from './metrics';
import type { RawItem, RawRepoData } from './raw';

const DAY_MS = 24 * 3_600_000;
const SAMPLE_SIZE = 5;

function clip(text: string, max: number): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length > max ? `${oneLine.slice(0, max - 1)}…` : oneLine;
}

function recentMaintainerReplies(items: RawItem[]): string[] {
  return items
    .flatMap((item) =>
      item.responses.filter(
        (r) => !r.authorIsBot && isMaintainer(r.association) && r.body.trim().length > 0,
      ),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, SAMPLE_SIZE)
    .map((r) => clip(r.body, 280));
}

/** Turns raw GitHub data into validated Facts. Pure: same input, same output. */
export function buildFacts(raw: RawRepoData, nowMs: number): Facts {
  const sinceMs = nowMs - FACTS_WINDOW_DAYS * DAY_MS;
  const inWindow = (item: RawItem) => !item.authorIsBot && Date.parse(item.createdAt) >= sinceMs;

  const prs = raw.prs.filter(inWindow);
  const issues = raw.issues.filter(inWindow);
  const commits = raw.commits.filter((c) => !isBotCommit(c));

  const base = {
    repo: raw.meta,
    windowDays: FACTS_WINDOW_DAYS,
    collectedAt: new Date(nowMs).toISOString(),
    counts: {
      prsOpened: prs.length,
      prsMerged: prs.filter((pr) => pr.mergedAt !== null).length,
      issuesOpened: issues.length,
      issuesClosed: issues.filter((issue) => issue.closedAt !== null).length,
    },
    docs: raw.docs,
    sampling: raw.sampling,
  };

  if (prs.length < MIN_ITEMS_FOR_ANALYSIS && issues.length < MIN_ITEMS_FOR_ANALYSIS) {
    return FactsSchema.parse({
      status: 'insufficient_data',
      ...base,
      reason: `Only ${prs.length} human PRs and ${issues.length} human issues in the last ${FACTS_WINDOW_DAYS} days (need ${MIN_ITEMS_FOR_ANALYSIS} of either).`,
    });
  }

  const responsiveness = maintainerResponsiveness([...prs, ...issues]);
  const commitsPerWeek = weeklyCommitCounts(commits, nowMs);

  return FactsSchema.parse({
    status: 'ok',
    ...base,
    metrics: {
      medianPrMergeHours: medianPrMergeHours(prs),
      medianFirstResponseHours: responsiveness.medianHours,
      maintainerResponseRate: responsiveness.responseRate,
      issueCloseRatio: issueCloseRatio(issues),
      commitsPerWeek,
      medianCommitsPerWeek: median(commitsPerWeek) ?? 0,
      topContributorCommitShare: topContributorCommitShare(commits),
      newContributorPrMergeRate: newContributorPrMergeRate(prs, new Set(raw.newContributorLogins)),
      stalePrRatio: ratio(raw.stalePrCount, raw.openPrCount),
      staleIssueRatio: ratio(raw.staleIssueCount, raw.openIssueCount),
      goodFirstIssueCount: raw.goodFirstIssueCount,
    },
    samples: {
      prTitles: prs.slice(0, SAMPLE_SIZE).map((pr) => clip(pr.title, 200)),
      issueTitles: issues.slice(0, SAMPLE_SIZE).map((issue) => clip(issue.title, 200)),
      maintainerReplies: recentMaintainerReplies([...prs, ...issues]),
    },
  });
}
