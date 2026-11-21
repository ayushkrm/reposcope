import type { Docs, MetricName, Metrics, SufficientFacts } from '@reposcope/shared';

export function formatHours(hours: number | null): string {
  if (hours === null) return '—';
  if (hours < 1) return `${Math.round(hours * 60)} min`;
  if (hours < 48) return `${Math.round(hours * 10) / 10} h`;
  return `${Math.round((hours / 24) * 10) / 10} days`;
}

export function formatPercent(ratio: number | null): string {
  return ratio === null ? '—' : `${Math.round(ratio * 100)}%`;
}

export function formatYesNo(value: boolean): string {
  return value ? 'Yes' : 'No';
}

export interface MetricRow {
  key: MetricName;
  label: string;
  value: string;
  hint: string;
}

/** Human labels for every metric, in display order. Keys match the LLM's citation names. */
export const METRIC_LABELS: Record<MetricName, string> = {
  prsOpened: 'PRs opened',
  prsMerged: 'PRs merged',
  issuesOpened: 'Issues opened',
  issuesClosed: 'Issues closed',
  medianPrMergeHours: 'Median PR merge time',
  medianFirstResponseHours: 'Median first maintainer response',
  maintainerResponseRate: 'Items that got a maintainer reply',
  issueCloseRatio: 'Issue close ratio',
  commitsPerWeek: 'Commits per week (12 wk)',
  medianCommitsPerWeek: 'Median commits per week',
  topContributorCommitShare: 'Top contributor commit share',
  newContributorPrMergeRate: 'First-time contributor merge rate',
  stalePrRatio: 'Stale open PRs (30+ days)',
  staleIssueRatio: 'Stale open issues (30+ days)',
  goodFirstIssueCount: 'Open good-first-issues',
  hasReadme: 'README',
  hasContributing: 'CONTRIBUTING guide',
  hasCodeOfConduct: 'Code of conduct',
  hasLicense: 'License',
  hasIssueTemplate: 'Issue template',
  hasPrTemplate: 'PR template',
};

function metricValue(
  key: MetricName,
  metrics: Metrics,
  docs: Docs,
  facts: SufficientFacts,
): string {
  switch (key) {
    case 'prsOpened':
    case 'prsMerged':
    case 'issuesOpened':
    case 'issuesClosed':
      return String(facts.counts[key]);
    case 'medianPrMergeHours':
    case 'medianFirstResponseHours':
      return formatHours(metrics[key]);
    case 'maintainerResponseRate':
    case 'issueCloseRatio':
    case 'topContributorCommitShare':
    case 'newContributorPrMergeRate':
    case 'stalePrRatio':
    case 'staleIssueRatio':
      return formatPercent(metrics[key]);
    case 'commitsPerWeek':
      return metrics.commitsPerWeek.join(' · ');
    case 'medianCommitsPerWeek':
      return String(metrics.medianCommitsPerWeek);
    case 'goodFirstIssueCount':
      return String(metrics.goodFirstIssueCount);
    case 'hasReadme':
    case 'hasContributing':
    case 'hasCodeOfConduct':
    case 'hasLicense':
    case 'hasIssueTemplate':
    case 'hasPrTemplate':
      return formatYesNo(docs[key]);
  }
}

const HINTS: Partial<Record<MetricName, string>> = {
  medianFirstResponseHours: 'Issues/PRs opened by non-maintainers',
  topContributorCommitShare: 'Lower means less depends on one person',
  newContributorPrMergeRate: 'Share of newcomers whose first PR was merged',
  commitsPerWeek: 'Oldest week first',
};

export function metricRows(facts: SufficientFacts): MetricRow[] {
  return (Object.keys(METRIC_LABELS) as MetricName[]).map((key) => ({
    key,
    label: METRIC_LABELS[key],
    value: metricValue(key, facts.metrics, facts.docs, facts),
    hint: HINTS[key] ?? '',
  }));
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
