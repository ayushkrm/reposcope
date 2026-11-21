import type { Docs, RepoMeta, Sampling } from '@reposcope/shared';

// Normalized GitHub data, before any metric is computed. Keeping fetch and compute apart
// lets every metric be unit-tested with plain objects.

export interface RawResponse {
  authorLogin: string | null;
  authorIsBot: boolean;
  association: string;
  createdAt: string;
  body: string;
}

export interface RawItem {
  number: number;
  title: string;
  createdAt: string;
  closedAt: string | null;
  authorLogin: string | null;
  authorIsBot: boolean;
  association: string;
  /** Comments and reviews, in any order. */
  responses: RawResponse[];
}

export interface RawPr extends RawItem {
  mergedAt: string | null;
  state: 'OPEN' | 'CLOSED' | 'MERGED';
}

export interface RawIssue extends RawItem {
  state: 'OPEN' | 'CLOSED';
}

export interface RawCommit {
  committedDate: string;
  authorLogin: string | null;
  authorName: string | null;
}

export interface RawRepoData {
  meta: RepoMeta;
  docs: Docs;
  /** Newest first, as returned by GitHub. May include items older than the window. */
  prs: RawPr[];
  issues: RawIssue[];
  commits: RawCommit[];
  openPrCount: number;
  openIssueCount: number;
  stalePrCount: number;
  staleIssueCount: number;
  goodFirstIssueCount: number;
  /** Lowercase logins whose first PR in the window was their first PR to the repo ever. */
  newContributorLogins: string[];
  sampling: Sampling;
}
