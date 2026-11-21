import { describe, expect, it } from 'vitest';
import { isBotLogin } from './bots';
import {
  firstMaintainerResponseHours,
  isBotCommit,
  issueCloseRatio,
  maintainerResponsiveness,
  median,
  medianPrMergeHours,
  newContributorPrMergeRate,
  topContributorCommitShare,
  weeklyCommitCounts,
} from './metrics';
import type { RawCommit, RawIssue, RawPr, RawResponse } from './raw';

const T0 = Date.parse('2026-06-01T00:00:00Z');
const at = (hours: number) => new Date(T0 + hours * 3_600_000).toISOString();

function reply(overrides: Partial<RawResponse> = {}): RawResponse {
  return {
    authorLogin: 'maint',
    authorIsBot: false,
    association: 'MEMBER',
    createdAt: at(1),
    body: 'Thanks!',
    ...overrides,
  };
}

function pr(overrides: Partial<RawPr> = {}): RawPr {
  return {
    number: 1,
    title: 'PR',
    createdAt: at(0),
    closedAt: null,
    mergedAt: null,
    state: 'OPEN',
    authorLogin: 'alice',
    authorIsBot: false,
    association: 'CONTRIBUTOR',
    responses: [],
    ...overrides,
  };
}

function issue(overrides: Partial<RawIssue> = {}): RawIssue {
  return {
    number: 1,
    title: 'Issue',
    createdAt: at(0),
    closedAt: null,
    state: 'OPEN',
    authorLogin: 'bob',
    authorIsBot: false,
    association: 'NONE',
    responses: [],
    ...overrides,
  };
}

const commit = (
  login: string | null,
  hoursAgoFromNow: number,
  now: number,
  name: string | null = null,
): RawCommit => ({
  committedDate: new Date(now - hoursAgoFromNow * 3_600_000).toISOString(),
  authorLogin: login,
  authorName: name,
});

describe('isBotLogin / isBotCommit', () => {
  it('detects [bot] suffixes and known bot names', () => {
    for (const login of [
      'dependabot[bot]',
      'renovate',
      'github-actions',
      'Dependabot',
      'my-app[bot]',
    ]) {
      expect(isBotLogin(login)).toBe(true);
    }
    for (const login of ['alice', 'robotics-dev', null, undefined]) {
      expect(isBotLogin(login)).toBe(false);
    }
  });

  it('checks commit author name when there is no linked user', () => {
    expect(
      isBotCommit({ committedDate: at(0), authorLogin: null, authorName: 'dependabot[bot]' }),
    ).toBe(true);
  });
});

describe('median', () => {
  it('handles odd, even and empty inputs', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});

describe('medianPrMergeHours', () => {
  it('uses only merged PRs', () => {
    const prs = [
      pr({ mergedAt: at(10) }),
      pr({ mergedAt: at(30) }),
      pr({ mergedAt: at(20) }),
      pr({ mergedAt: null }),
    ];
    expect(medianPrMergeHours(prs)).toBe(20);
  });

  it('is null when nothing merged', () => {
    expect(medianPrMergeHours([pr()])).toBeNull();
  });
});

describe('firstMaintainerResponseHours', () => {
  it('returns hours to the earliest maintainer reply', () => {
    const item = issue({ responses: [reply({ createdAt: at(5) }), reply({ createdAt: at(2) })] });
    expect(firstMaintainerResponseHours(item)).toBe(2);
  });

  it('ignores bots, non-maintainers and the author replying to themselves', () => {
    const item = issue({
      authorLogin: 'bob',
      responses: [
        reply({ authorLogin: 'ci', authorIsBot: true, createdAt: at(1) }),
        reply({ authorLogin: 'random', association: 'NONE', createdAt: at(1) }),
        reply({ authorLogin: 'bob', association: 'COLLABORATOR', createdAt: at(1) }),
      ],
    });
    expect(firstMaintainerResponseHours(item)).toBeNull();
  });
});

describe('maintainerResponsiveness', () => {
  it('skips items opened by maintainers and reports the response rate', () => {
    const items = [
      issue({ responses: [reply({ createdAt: at(4) })] }),
      issue({ responses: [reply({ createdAt: at(8) })] }),
      issue({ responses: [] }), // never answered
      issue({ association: 'OWNER', responses: [] }), // maintainer's own issue: excluded
    ];
    expect(maintainerResponsiveness(items)).toEqual({ medianHours: 6, responseRate: 0.667 });
  });
});

describe('issueCloseRatio', () => {
  it('is closed / opened', () => {
    expect(
      issueCloseRatio([issue({ closedAt: at(1) }), issue(), issue(), issue({ closedAt: at(2) })]),
    ).toBe(0.5);
    expect(issueCloseRatio([])).toBeNull();
  });
});

describe('weeklyCommitCounts', () => {
  it('buckets commits into 12 weeks, oldest first', () => {
    const now = T0;
    const commits = [
      commit('a', 1, now), // this week
      commit('a', 2, now), // this week
      commit('a', 24 * 8, now), // last week
      commit('a', 24 * 7 * 11 + 1, now), // oldest bucket
      commit('a', 24 * 7 * 12 + 1, now), // too old
    ];
    const counts = weeklyCommitCounts(commits, now);
    expect(counts).toHaveLength(12);
    expect(counts[11]).toBe(2);
    expect(counts[10]).toBe(1);
    expect(counts[0]).toBe(1);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(4);
  });
});

describe('topContributorCommitShare', () => {
  it('is the top author share, falling back to commit author name', () => {
    const now = T0;
    const commits = [
      commit('alice', 1, now),
      commit('Alice', 2, now),
      commit('alice', 3, now),
      commit(null, 4, now, 'Bob'),
    ];
    expect(topContributorCommitShare(commits)).toBe(0.75);
    expect(topContributorCommitShare([])).toBeNull();
  });
});

describe('newContributorPrMergeRate', () => {
  it("counts only each newcomer's first PR", () => {
    const prs = [
      pr({ authorLogin: 'newbie1', createdAt: at(0), mergedAt: at(5) }),
      pr({ authorLogin: 'newbie1', createdAt: at(10), mergedAt: null }), // second PR ignored
      pr({ authorLogin: 'newbie2', createdAt: at(1), mergedAt: null }),
      pr({ authorLogin: 'veteran', createdAt: at(1), mergedAt: at(2) }), // not new
    ];
    expect(newContributorPrMergeRate(prs, new Set(['newbie1', 'newbie2']))).toBe(0.5);
    expect(newContributorPrMergeRate(prs, new Set())).toBeNull();
  });
});
