import { describe, expect, it } from 'vitest';
import type { SufficientFacts } from '@reposcope/shared';
import { collectFacts } from './collectFacts';
import { buildFacts } from './facts';
import { MemoryEtagCache } from './http';
import type { RawRepoData } from './raw';

// End-to-end: mocked GitHub REST + GraphQL responses in, validated Facts out.

const NOW = Date.parse('2026-06-01T00:00:00Z');
const HOUR = 3_600_000;
const ago = (hours: number) => new Date(NOW - hours * HOUR).toISOString();
const later = (iso: string, hours: number) =>
  new Date(Date.parse(iso) + hours * HOUR).toISOString();

const maintainer = { login: 'maint', __typename: 'User' };

function makePrs() {
  // 10 human PRs: the first 6 merged after 1..6 hours, each answered by a maintainer in 2h.
  const human = Array.from({ length: 10 }, (_, i) => {
    const createdAt = ago(100 + i * 10);
    return {
      number: i + 1,
      title: `PR ${i + 1}`,
      createdAt,
      mergedAt: i < 6 ? later(createdAt, i + 1) : null,
      closedAt: i < 6 ? later(createdAt, i + 1) : null,
      state: i < 6 ? 'MERGED' : 'OPEN',
      // Already flipped to CONTRIBUTOR after merge; the search check must still find them new.
      authorAssociation: 'CONTRIBUTOR',
      author: { login: i === 0 ? 'newbie' : 'alice', __typename: 'User' },
      comments: { nodes: [] },
      reviews: {
        nodes: [
          {
            author: maintainer,
            authorAssociation: 'MEMBER',
            submittedAt: later(createdAt, 2),
            body: 'Looks good, thanks!',
          },
        ],
      },
    };
  });
  const bot = {
    ...human[0],
    number: 99,
    createdAt: ago(5),
    author: { login: 'dependabot', __typename: 'Bot' },
  };
  const tooOld = { ...human[1], number: 100, createdAt: ago(24 * 120) };
  return [bot, ...human, tooOld];
}

function makeIssues() {
  // 10 issues: 4 closed, 5 answered by a maintainer after 4h.
  return Array.from({ length: 10 }, (_, i) => {
    const createdAt = ago(50 + i * 5);
    return {
      number: 200 + i,
      title: `Issue ${i}`,
      createdAt,
      closedAt: i < 4 ? later(createdAt, 24) : null,
      state: i < 4 ? 'CLOSED' : 'OPEN',
      authorAssociation: 'NONE',
      author: { login: 'bob', __typename: 'User' },
      comments: {
        nodes:
          i < 5
            ? [
                {
                  author: maintainer,
                  authorAssociation: 'MEMBER',
                  createdAt: later(createdAt, 4),
                  body: 'Can you share a repro?',
                },
              ]
            : [],
      },
    };
  });
}

function makeCommits() {
  const alice = Array.from({ length: 6 }, (_, i) => ({
    committedDate: ago(i + 1),
    author: { name: 'Alice', user: { login: 'alice' } },
  }));
  const bob = Array.from({ length: 2 }, () => ({
    committedDate: ago(24 * 7 * 3 + 1),
    author: { name: 'Bob', user: { login: 'bob' } },
  }));
  const bot = { committedDate: ago(2), author: { name: 'dependabot[bot]', user: null } };
  return [...alice, ...bob, bot];
}

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json', etag: '"x"' },
  });
}

const page = (nodes: unknown[]) => ({ pageInfo: { hasNextPage: false, endCursor: null }, nodes });

const fakeGithub: typeof fetch = async (input, init) => {
  const url = String(input);
  if (url.endsWith('/repos/acme/widget')) {
    return json({
      id: 42,
      name: 'Widget',
      owner: { login: 'Acme' },
      language: 'TypeScript',
      stargazers_count: 1234,
      archived: false,
      license: { spdx_id: 'MIT' },
    });
  }
  if (url.endsWith('/community/profile')) {
    return json({
      files: {
        readme: { url: 'x' },
        contributing: null,
        code_of_conduct: null,
        code_of_conduct_file: { url: 'x' },
        license: { key: 'mit' },
        issue_template: null,
        pull_request_template: { url: 'x' },
      },
    });
  }
  if (url.includes('/search/issues')) return json({ total_count: 4 });

  const body = JSON.parse(String(init?.body)) as {
    query: string;
    variables: Record<string, string>;
  };
  if (body.query.includes('RepoPullRequests')) {
    return json({ data: { repository: { pullRequests: page(makePrs()) } } });
  }
  if (body.query.includes('RepoIssues')) {
    return json({ data: { repository: { issues: page(makeIssues()) } } });
  }
  if (body.query.includes('RepoCommits')) {
    return json({
      data: { repository: { defaultBranchRef: { target: { history: page(makeCommits()) } } } },
    });
  }
  if (body.query.includes('RepoCounts')) {
    return json({
      data: {
        openPrs: { issueCount: 20 },
        stalePrs: { issueCount: 5 },
        openIssues: { issueCount: 40 },
        staleIssues: { issueCount: 10 },
      },
    });
  }
  if (body.query.includes('PriorMerged')) {
    // Only "newbie" has no merged PR before their first one in the window.
    const data: Record<string, { issueCount: number }> = {};
    for (const [key, q] of Object.entries(body.variables)) {
      data[key.replace('q', 'a')] = { issueCount: q.includes('author:newbie ') ? 0 : 3 };
    }
    return json({ data });
  }
  throw new Error(`Unexpected request: ${url}`);
};

async function collect(): Promise<SufficientFacts> {
  const facts = await collectFacts({
    token: 't',
    owner: 'acme',
    name: 'widget',
    nowMs: NOW,
    fetchImpl: fakeGithub,
    etagCache: new MemoryEtagCache(),
  });
  if (facts.status !== 'ok') throw new Error('expected sufficient facts');
  return facts;
}

describe('collectFacts (mocked GitHub)', () => {
  it('normalizes repo metadata', async () => {
    const facts = await collect();
    expect(facts.repo).toEqual({
      owner: 'acme',
      name: 'widget',
      githubId: 42,
      language: 'TypeScript',
      stars: 1234,
      isArchived: false,
      licenseSpdx: 'MIT',
    });
  });

  it('counts only human items inside the 90-day window', async () => {
    const facts = await collect();
    expect(facts.counts).toEqual({
      prsOpened: 10,
      prsMerged: 6,
      issuesOpened: 10,
      issuesClosed: 4,
    });
  });

  it('computes median PR merge time', async () => {
    expect((await collect()).metrics.medianPrMergeHours).toBe(3.5);
  });

  it('computes median time to first maintainer response and response rate', async () => {
    const { metrics } = await collect();
    expect(metrics.medianFirstResponseHours).toBe(2);
    expect(metrics.maintainerResponseRate).toBe(0.75);
  });

  it('computes issue close ratio', async () => {
    expect((await collect()).metrics.issueCloseRatio).toBe(0.4);
  });

  it('computes commits per week and excludes bot commits', async () => {
    const { metrics } = await collect();
    expect(metrics.commitsPerWeek).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 6]);
    expect(metrics.medianCommitsPerWeek).toBe(0);
  });

  it('computes top contributor commit share', async () => {
    expect((await collect()).metrics.topContributorCommitShare).toBe(0.75);
  });

  it('computes new contributor PR merge rate using prior-merge search', async () => {
    expect((await collect()).metrics.newContributorPrMergeRate).toBe(1);
  });

  it('computes stale PR and issue ratios', async () => {
    const { metrics } = await collect();
    expect(metrics.stalePrRatio).toBe(0.25);
    expect(metrics.staleIssueRatio).toBe(0.25);
  });

  it('reports good-first-issue count and docs presence', async () => {
    const facts = await collect();
    expect(facts.metrics.goodFirstIssueCount).toBe(4);
    expect(facts.docs).toEqual({
      hasReadme: true,
      hasContributing: false,
      hasCodeOfConduct: true,
      hasLicense: true,
      hasIssueTemplate: false,
      hasPrTemplate: true,
    });
  });

  it('includes short samples for the LLM', async () => {
    const { samples } = await collect();
    expect(samples.prTitles).toHaveLength(5);
    expect(samples.maintainerReplies[0]).toBeTruthy();
  });
});

describe('buildFacts insufficient data', () => {
  it('returns insufficient_data when both PRs and issues are under 10', () => {
    const raw: RawRepoData = {
      meta: {
        owner: 'a',
        name: 'b',
        githubId: 1,
        language: null,
        stars: 0,
        isArchived: false,
        licenseSpdx: null,
      },
      docs: {
        hasReadme: true,
        hasContributing: false,
        hasCodeOfConduct: false,
        hasLicense: false,
        hasIssueTemplate: false,
        hasPrTemplate: false,
      },
      prs: [],
      issues: [],
      commits: [],
      openPrCount: 0,
      openIssueCount: 0,
      stalePrCount: 0,
      staleIssueCount: 0,
      goodFirstIssueCount: 0,
      newContributorLogins: [],
      sampling: {
        prsTruncated: false,
        issuesTruncated: false,
        commitsTruncated: false,
        newContributorsTruncated: false,
      },
    };
    const facts = buildFacts(raw, NOW);
    expect(facts.status).toBe('insufficient_data');
    if (facts.status === 'insufficient_data') expect(facts.reason).toMatch(/0 human PRs/);
  });
});
