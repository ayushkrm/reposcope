import type { InsufficientFacts, LlmAnalysis, SufficientFacts } from '@reposcope/shared';

const base = {
  repo: {
    owner: 'acme',
    name: 'widget',
    githubId: 42,
    language: 'TypeScript',
    stars: 100,
    isArchived: false,
    licenseSpdx: 'MIT',
  },
  windowDays: 90,
  collectedAt: '2026-06-01T00:00:00.000Z',
  counts: { prsOpened: 20, prsMerged: 15, issuesOpened: 30, issuesClosed: 20 },
  docs: {
    hasReadme: true,
    hasContributing: true,
    hasCodeOfConduct: false,
    hasLicense: true,
    hasIssueTemplate: true,
    hasPrTemplate: false,
  },
  sampling: {
    prsTruncated: false,
    issuesTruncated: false,
    commitsTruncated: false,
    newContributorsTruncated: false,
  },
};

export const sufficientFacts: SufficientFacts = {
  status: 'ok',
  ...base,
  metrics: {
    medianPrMergeHours: 20,
    medianFirstResponseHours: 5,
    maintainerResponseRate: 0.8,
    issueCloseRatio: 0.66,
    commitsPerWeek: [3, 4, 5, 2, 6, 7, 3, 4, 5, 6, 2, 3],
    medianCommitsPerWeek: 4,
    topContributorCommitShare: 0.4,
    newContributorPrMergeRate: 0.5,
    stalePrRatio: 0.1,
    staleIssueRatio: 0.2,
    goodFirstIssueCount: 3,
  },
  samples: {
    prTitles: ['Fix bug'],
    issueTitles: ['Crash on start'],
    maintainerReplies: ['Thanks!'],
  },
};

export const insufficientFacts: InsufficientFacts = {
  status: 'insufficient_data',
  ...base,
  counts: { prsOpened: 2, prsMerged: 1, issuesOpened: 1, issuesClosed: 0 },
  reason: 'Only 2 human PRs and 1 human issues in the last 90 days (need 10 of either).',
};

export const validAnalysis: LlmAnalysis = {
  overall: 74,
  activity: 78,
  responsiveness: 70,
  newcomerFriendliness: 68,
  verdict: 'Actively maintained with responsive maintainers.',
  strengths: [{ text: 'Maintainers reply within hours.', metrics: ['medianFirstResponseHours'] }],
  risks: [{ text: 'No code of conduct.', metrics: ['hasCodeOfConduct'] }],
  suggestions: [{ text: 'Add a PR template.', metrics: ['hasPrTemplate'] }],
  confidence: 'medium',
  citedMetrics: ['medianFirstResponseHours', 'hasCodeOfConduct', 'hasPrTemplate'],
};
