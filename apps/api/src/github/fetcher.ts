import { z } from 'zod';
import { FACTS_WINDOW_DAYS, STALE_AFTER_DAYS, type Docs, type RepoMeta } from '@reposcope/shared';
import { isBotLogin } from './bots';
import type { GithubHttp } from './http';
import {
  COMMITS_QUERY,
  COUNTS_QUERY,
  ISSUES_QUERY,
  PULL_REQUESTS_QUERY,
  buildPriorMergedQuery,
} from './queries';
import { isMaintainer } from './metrics';
import type { RawCommit, RawIssue, RawPr, RawRepoData, RawResponse } from './raw';

const DAY_MS = 24 * 3_600_000;

// Caps keep a single analysis of a huge repo within a predictable API budget.
// When a cap is hit, Facts.sampling says so.
const MAX_ITEM_PAGES = 10; // 500 PRs / 500 issues
const MAX_COMMIT_PAGES = 10; // 1000 commits
const MAX_NEW_CONTRIBUTOR_CHECKS = 60;
const NEW_CONTRIBUTOR_BATCH = 30;

const BOT_EXCLUSION = '-author:app/dependabot -author:app/renovate -author:app/github-actions';

// ---------- response schemas ----------

const ActorSchema = z.object({ login: z.string(), __typename: z.string() }).nullable();
const PageInfoSchema = z.object({ hasNextPage: z.boolean(), endCursor: z.string().nullable() });
const CommentSchema = z.object({
  author: ActorSchema,
  authorAssociation: z.string(),
  createdAt: z.string(),
  body: z.string(),
});
const ReviewSchema = z.object({
  author: ActorSchema,
  authorAssociation: z.string(),
  submittedAt: z.string().nullable(),
  body: z.string(),
});

const PrNodeSchema = z.object({
  number: z.number(),
  title: z.string(),
  createdAt: z.string(),
  mergedAt: z.string().nullable(),
  closedAt: z.string().nullable(),
  state: z.enum(['OPEN', 'CLOSED', 'MERGED']),
  authorAssociation: z.string(),
  author: ActorSchema,
  comments: z.object({ nodes: z.array(CommentSchema.nullable()) }),
  reviews: z.object({ nodes: z.array(ReviewSchema.nullable()) }),
});

const IssueNodeSchema = z.object({
  number: z.number(),
  title: z.string(),
  createdAt: z.string(),
  closedAt: z.string().nullable(),
  state: z.enum(['OPEN', 'CLOSED']),
  authorAssociation: z.string(),
  author: ActorSchema,
  comments: z.object({ nodes: z.array(CommentSchema.nullable()) }),
});

const PrPageSchema = z.object({
  repository: z
    .object({
      pullRequests: z.object({ pageInfo: PageInfoSchema, nodes: z.array(PrNodeSchema.nullable()) }),
    })
    .nullable(),
});

const IssuePageSchema = z.object({
  repository: z
    .object({
      issues: z.object({ pageInfo: PageInfoSchema, nodes: z.array(IssueNodeSchema.nullable()) }),
    })
    .nullable(),
});

const CommitPageSchema = z.object({
  repository: z
    .object({
      defaultBranchRef: z
        .object({
          target: z
            .object({
              history: z
                .object({
                  pageInfo: PageInfoSchema,
                  nodes: z.array(
                    z
                      .object({
                        committedDate: z.string(),
                        author: z
                          .object({
                            name: z.string().nullable(),
                            user: z.object({ login: z.string() }).nullable(),
                          })
                          .nullable(),
                      })
                      .nullable(),
                  ),
                })
                .optional(),
            })
            .nullable(),
        })
        .nullable(),
    })
    .nullable(),
});

const IssueCountSchema = z.object({ issueCount: z.number().int() });
const CountsResponseSchema = z.object({
  openPrs: IssueCountSchema,
  openIssues: IssueCountSchema,
  stalePrs: IssueCountSchema,
  staleIssues: IssueCountSchema,
});
const PriorMergedResponseSchema = z.record(IssueCountSchema);

const RepoRestSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  owner: z.object({ login: z.string() }),
  language: z.string().nullable(),
  stargazers_count: z.number().int(),
  archived: z.boolean(),
  license: z.object({ spdx_id: z.string().nullable() }).nullable(),
});

// Each file entry is an object when present and null when missing.
const presentFile = z.unknown().nullable().optional();
const CommunityProfileSchema = z.object({
  files: z.object({
    readme: presentFile,
    contributing: presentFile,
    code_of_conduct: presentFile,
    code_of_conduct_file: presentFile,
    license: presentFile,
    issue_template: presentFile,
    pull_request_template: presentFile,
  }),
});

const SearchCountSchema = z.object({ total_count: z.number().int() });

// ---------- helpers ----------

type Actor = z.infer<typeof ActorSchema>;

function actorIsBot(actor: Actor): boolean {
  return actor?.__typename === 'Bot' || isBotLogin(actor?.login);
}

function toResponse(
  author: Actor,
  association: string,
  createdAt: string | null,
  body: string,
): RawResponse | null {
  if (!createdAt) return null;
  return {
    authorLogin: author?.login ?? null,
    authorIsBot: actorIsBot(author),
    association,
    createdAt,
    body,
  };
}

function nonNull<T>(value: T | null): value is T {
  return value !== null;
}

/** Search date qualifiers accept ISO timestamps without milliseconds. */
export function searchTimestamp(ms: number): string {
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

interface Page<N> {
  nodes: N[];
  hasNextPage: boolean;
  endCursor: string | null;
}

/** Follows cursors until `isPastWindow` hits, pages run out, or the page cap is reached. */
async function paginate<N>(
  fetchPage: (cursor: string | null) => Promise<Page<N>>,
  isPastWindow: (node: N) => boolean,
  maxPages: number,
): Promise<{ nodes: N[]; truncated: boolean }> {
  const nodes: N[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < maxPages; page++) {
    const result = await fetchPage(cursor);
    for (const node of result.nodes) {
      if (isPastWindow(node)) return { nodes, truncated: false };
      nodes.push(node);
    }
    if (!result.hasNextPage || !result.endCursor) return { nodes, truncated: false };
    cursor = result.endCursor;
  }
  return { nodes, truncated: true };
}

// ---------- fetchers ----------

async function fetchMeta(http: GithubHttp, owner: string, name: string): Promise<RepoMeta> {
  const repo = await http.rest(`/repos/${owner}/${name}`, RepoRestSchema);
  return {
    owner: repo.owner.login.toLowerCase(),
    name: repo.name.toLowerCase(),
    githubId: repo.id,
    language: repo.language,
    stars: repo.stargazers_count,
    isArchived: repo.archived,
    licenseSpdx: repo.license?.spdx_id ?? null,
  };
}

async function fetchDocs(http: GithubHttp, owner: string, name: string): Promise<Docs> {
  const { files } = await http.rest(
    `/repos/${owner}/${name}/community/profile`,
    CommunityProfileSchema,
  );
  return {
    hasReadme: files.readme != null,
    hasContributing: files.contributing != null,
    hasCodeOfConduct: files.code_of_conduct != null || files.code_of_conduct_file != null,
    hasLicense: files.license != null,
    hasIssueTemplate: files.issue_template != null,
    hasPrTemplate: files.pull_request_template != null,
  };
}

async function fetchGoodFirstIssueCount(
  http: GithubHttp,
  owner: string,
  name: string,
): Promise<number> {
  // Comma-separated labels are OR'ed; covers both common spellings.
  const q = `repo:${owner}/${name} is:issue is:open label:"good first issue","good-first-issue"`;
  const result = await http.rest(
    `/search/issues?${new URLSearchParams({ q, per_page: '1' }).toString()}`,
    SearchCountSchema,
  );
  return result.total_count;
}

async function fetchPrs(http: GithubHttp, owner: string, name: string, sinceMs: number) {
  return paginate<RawPr>(
    async (cursor) => {
      const data = await http.graphql(PULL_REQUESTS_QUERY, { owner, name, cursor }, PrPageSchema);
      const conn = data.repository?.pullRequests;
      if (!conn) return { nodes: [], hasNextPage: false, endCursor: null };
      return {
        hasNextPage: conn.pageInfo.hasNextPage,
        endCursor: conn.pageInfo.endCursor,
        nodes: conn.nodes.filter(nonNull).map((pr) => ({
          number: pr.number,
          title: pr.title,
          createdAt: pr.createdAt,
          mergedAt: pr.mergedAt,
          closedAt: pr.closedAt,
          state: pr.state,
          authorLogin: pr.author?.login ?? null,
          authorIsBot: actorIsBot(pr.author),
          association: pr.authorAssociation,
          responses: [
            ...pr.comments.nodes
              .filter(nonNull)
              .map((c) => toResponse(c.author, c.authorAssociation, c.createdAt, c.body)),
            ...pr.reviews.nodes
              .filter(nonNull)
              .map((r) => toResponse(r.author, r.authorAssociation, r.submittedAt, r.body)),
          ].filter(nonNull),
        })),
      };
    },
    (pr) => Date.parse(pr.createdAt) < sinceMs,
    MAX_ITEM_PAGES,
  );
}

async function fetchIssues(http: GithubHttp, owner: string, name: string, sinceMs: number) {
  return paginate<RawIssue>(
    async (cursor) => {
      const data = await http.graphql(ISSUES_QUERY, { owner, name, cursor }, IssuePageSchema);
      const conn = data.repository?.issues;
      if (!conn) return { nodes: [], hasNextPage: false, endCursor: null };
      return {
        hasNextPage: conn.pageInfo.hasNextPage,
        endCursor: conn.pageInfo.endCursor,
        nodes: conn.nodes.filter(nonNull).map((issue) => ({
          number: issue.number,
          title: issue.title,
          createdAt: issue.createdAt,
          closedAt: issue.closedAt,
          state: issue.state,
          authorLogin: issue.author?.login ?? null,
          authorIsBot: actorIsBot(issue.author),
          association: issue.authorAssociation,
          responses: issue.comments.nodes
            .filter(nonNull)
            .map((c) => toResponse(c.author, c.authorAssociation, c.createdAt, c.body))
            .filter(nonNull),
        })),
      };
    },
    (issue) => Date.parse(issue.createdAt) < sinceMs,
    MAX_ITEM_PAGES,
  );
}

async function fetchCommits(http: GithubHttp, owner: string, name: string, sinceMs: number) {
  const since = new Date(sinceMs).toISOString();
  return paginate<RawCommit>(
    async (cursor) => {
      const data = await http.graphql(
        COMMITS_QUERY,
        { owner, name, since, cursor },
        CommitPageSchema,
      );
      // Empty repos have no default branch; that's zero commits, not an error.
      const history = data.repository?.defaultBranchRef?.target?.history;
      if (!history) return { nodes: [], hasNextPage: false, endCursor: null };
      return {
        hasNextPage: history.pageInfo.hasNextPage,
        endCursor: history.pageInfo.endCursor,
        nodes: history.nodes.filter(nonNull).map((c) => ({
          committedDate: c.committedDate,
          authorLogin: c.author?.user?.login ?? null,
          authorName: c.author?.name ?? null,
        })),
      };
    },
    () => false, // `since` already filters server-side
    MAX_COMMIT_PAGES,
  );
}

async function fetchCounts(http: GithubHttp, owner: string, name: string, nowMs: number) {
  const repo = `repo:${owner}/${name}`;
  const staleBefore = searchTimestamp(nowMs - STALE_AFTER_DAYS * DAY_MS);
  const data = await http.graphql(
    COUNTS_QUERY,
    {
      openPrs: `${repo} is:pr is:open ${BOT_EXCLUSION}`,
      openIssues: `${repo} is:issue is:open ${BOT_EXCLUSION}`,
      stalePrs: `${repo} is:pr is:open updated:<${staleBefore} ${BOT_EXCLUSION}`,
      staleIssues: `${repo} is:issue is:open updated:<${staleBefore} ${BOT_EXCLUSION}`,
    },
    CountsResponseSchema,
  );
  return {
    openPrCount: data.openPrs.issueCount,
    openIssueCount: data.openIssues.issueCount,
    stalePrCount: data.stalePrs.issueCount,
    staleIssueCount: data.staleIssues.issueCount,
  };
}

/**
 * authorAssociation is computed at query time, so a newcomer whose PR got merged already shows
 * as CONTRIBUTOR. To know who was new *when they opened their PR*, ask search whether each
 * author had any merged PR before their first PR in the window.
 */
async function fetchNewContributors(
  http: GithubHttp,
  owner: string,
  name: string,
  prs: RawPr[],
): Promise<{ logins: string[]; truncated: boolean }> {
  const firstPrAt = new Map<string, string>();
  for (const pr of prs) {
    if (pr.authorIsBot || !pr.authorLogin || isMaintainer(pr.association)) continue;
    const login = pr.authorLogin.toLowerCase();
    const seen = firstPrAt.get(login);
    if (!seen || pr.createdAt < seen) firstPrAt.set(login, pr.createdAt);
  }

  const candidates = [...firstPrAt.entries()].slice(0, MAX_NEW_CONTRIBUTOR_CHECKS);
  const truncated = firstPrAt.size > MAX_NEW_CONTRIBUTOR_CHECKS;
  const logins: string[] = [];

  for (let start = 0; start < candidates.length; start += NEW_CONTRIBUTOR_BATCH) {
    const batch = candidates.slice(start, start + NEW_CONTRIBUTOR_BATCH);
    const variables: Record<string, string> = {};
    batch.forEach(([login, createdAt], i) => {
      const before = searchTimestamp(Date.parse(createdAt));
      variables[`q${i}`] =
        `repo:${owner}/${name} is:pr is:merged author:${login} merged:<${before}`;
    });
    const data = await http.graphql(
      buildPriorMergedQuery(batch.length),
      variables,
      PriorMergedResponseSchema,
    );
    batch.forEach(([login], i) => {
      if ((data[`a${i}`]?.issueCount ?? 1) === 0) logins.push(login);
    });
  }
  return { logins, truncated };
}

export interface FetchOptions {
  nowMs: number;
}

export async function fetchRepoData(
  http: GithubHttp,
  owner: string,
  name: string,
  { nowMs }: FetchOptions,
): Promise<RawRepoData> {
  // Fail fast with a clean "not found" before spending calls on everything else.
  const meta = await fetchMeta(http, owner, name);
  const sinceMs = nowMs - FACTS_WINDOW_DAYS * DAY_MS;

  const [docs, goodFirstIssueCount, counts, prs, issues, commits] = await Promise.all([
    fetchDocs(http, meta.owner, meta.name),
    fetchGoodFirstIssueCount(http, meta.owner, meta.name),
    fetchCounts(http, meta.owner, meta.name, nowMs),
    fetchPrs(http, meta.owner, meta.name, sinceMs),
    fetchIssues(http, meta.owner, meta.name, sinceMs),
    // 12 weeks of commits; slightly less than the 90-day window by design (whole weeks).
    fetchCommits(http, meta.owner, meta.name, nowMs - 12 * 7 * DAY_MS),
  ]);

  const newContributors = await fetchNewContributors(http, meta.owner, meta.name, prs.nodes);

  return {
    meta,
    docs,
    prs: prs.nodes,
    issues: issues.nodes,
    commits: commits.nodes,
    goodFirstIssueCount,
    ...counts,
    newContributorLogins: newContributors.logins,
    sampling: {
      prsTruncated: prs.truncated,
      issuesTruncated: issues.truncated,
      commitsTruncated: commits.truncated,
      newContributorsTruncated: newContributors.truncated,
    },
  };
}
