import { z } from 'zod';

// Facts are raw, measured observations about a repo. They never contain scores: scoring is
// the LLM's job (see analysis.ts), so changing how we score never requires re-collecting data.

export const FACTS_WINDOW_DAYS = 90;
export const COMMIT_WEEKS = 12;
export const STALE_AFTER_DAYS = 30;
/** Below this many human PRs AND issues in the window, metrics are too noisy to score. */
export const MIN_ITEMS_FOR_ANALYSIS = 10;

/**
 * Every name the LLM may cite. Kept as one flat list so a citation is just a string the UI
 * can look up, regardless of whether it lives under counts, metrics or docs.
 */
export const METRIC_NAMES = [
  'prsOpened',
  'prsMerged',
  'issuesOpened',
  'issuesClosed',
  'medianPrMergeHours',
  'medianFirstResponseHours',
  'maintainerResponseRate',
  'issueCloseRatio',
  'commitsPerWeek',
  'medianCommitsPerWeek',
  'topContributorCommitShare',
  'newContributorPrMergeRate',
  'stalePrRatio',
  'staleIssueRatio',
  'goodFirstIssueCount',
  'hasReadme',
  'hasContributing',
  'hasCodeOfConduct',
  'hasLicense',
  'hasIssueTemplate',
  'hasPrTemplate',
] as const;

export const MetricNameSchema = z.enum(METRIC_NAMES);
export type MetricName = z.infer<typeof MetricNameSchema>;

const ratio = z.number().min(0).max(1).nullable();
const hours = z.number().nonnegative().nullable();
const count = z.number().int().nonnegative();

export const RepoMetaSchema = z.object({
  owner: z.string(),
  name: z.string(),
  githubId: z.number().int(),
  language: z.string().nullable(),
  stars: count,
  isArchived: z.boolean(),
  licenseSpdx: z.string().nullable(),
});

export const CountsSchema = z.object({
  prsOpened: count,
  prsMerged: count,
  issuesOpened: count,
  issuesClosed: count,
});

export const DocsSchema = z.object({
  hasReadme: z.boolean(),
  hasContributing: z.boolean(),
  hasCodeOfConduct: z.boolean(),
  hasLicense: z.boolean(),
  hasIssueTemplate: z.boolean(),
  hasPrTemplate: z.boolean(),
});

/** Null means "not measurable" (e.g. no merged PRs), which is different from zero. */
export const MetricsSchema = z.object({
  medianPrMergeHours: hours,
  medianFirstResponseHours: hours,
  maintainerResponseRate: ratio,
  issueCloseRatio: ratio,
  /** Oldest week first, newest last. */
  commitsPerWeek: z.array(count).length(COMMIT_WEEKS),
  medianCommitsPerWeek: z.number().nonnegative(),
  topContributorCommitShare: ratio,
  newContributorPrMergeRate: ratio,
  stalePrRatio: ratio,
  staleIssueRatio: ratio,
  goodFirstIssueCount: count,
});

/** Tells consumers (and the LLM) when a big repo was only partially sampled. */
export const SamplingSchema = z.object({
  prsTruncated: z.boolean(),
  issuesTruncated: z.boolean(),
  commitsTruncated: z.boolean(),
  newContributorsTruncated: z.boolean(),
});

/** Short, untrusted text excerpts that give the LLM tone and context. */
export const SamplesSchema = z.object({
  prTitles: z.array(z.string()),
  issueTitles: z.array(z.string()),
  maintainerReplies: z.array(z.string()),
});

const baseShape = {
  repo: RepoMetaSchema,
  windowDays: z.number().int().positive(),
  collectedAt: z.string().datetime(),
  counts: CountsSchema,
  docs: DocsSchema,
  sampling: SamplingSchema,
};

export const SufficientFactsSchema = z.object({
  status: z.literal('ok'),
  ...baseShape,
  metrics: MetricsSchema,
  samples: SamplesSchema,
});

export const InsufficientFactsSchema = z.object({
  status: z.literal('insufficient_data'),
  ...baseShape,
  reason: z.string(),
});

export const FactsSchema = z.discriminatedUnion('status', [
  SufficientFactsSchema,
  InsufficientFactsSchema,
]);

export type RepoMeta = z.infer<typeof RepoMetaSchema>;
export type Counts = z.infer<typeof CountsSchema>;
export type Docs = z.infer<typeof DocsSchema>;
export type Metrics = z.infer<typeof MetricsSchema>;
export type Sampling = z.infer<typeof SamplingSchema>;
export type SufficientFacts = z.infer<typeof SufficientFactsSchema>;
export type InsufficientFacts = z.infer<typeof InsufficientFactsSchema>;
export type Facts = z.infer<typeof FactsSchema>;
