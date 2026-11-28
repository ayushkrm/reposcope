import { randomBytes } from 'node:crypto';
import type { Response as SupertestResponse } from 'supertest';
import { vi } from 'vitest';
import type { GithubOAuthClient, GithubUser } from '../auth/github';
import type { Job, JobStore } from '../db/jobs';
import type { Repo, RepoStore } from '../db/repos';
import type { Snapshot, SnapshotStore } from '../db/snapshots';
import type { WatchedRepo, WatchlistStore } from '../db/watchlist';
import type { AppDeps } from '../deps';
import type { AnalyzeQueue } from '../queue/analyzeQueue';
import { createMemoryRateLimiter } from '../queue/rateLimiter';
import type { UpsertGithubUserInput, User, UserStore } from '../users/store';

export const FAKE_GITHUB_TOKEN = 'gho_fake_token';
export const FAKE_GITHUB_USER: GithubUser = {
  id: 9001,
  login: 'octocat',
  avatarUrl: 'https://avatars.githubusercontent.com/u/9001',
};

export class InMemoryUserStore implements UserStore {
  readonly users = new Map<number, User>();
  readonly tokens = new Map<number, string>();
  readonly upserts: UpsertGithubUserInput[] = [];
  private nextId = 1;

  async upsertGithubUser(input: UpsertGithubUserInput): Promise<User> {
    this.upserts.push(input);
    const existing = [...this.users.values()].find((u) => u.githubId === input.githubId);
    const user: User = {
      id: existing?.id ?? this.nextId++,
      githubId: input.githubId,
      username: input.username,
      avatarUrl: input.avatarUrl,
      createdAt: existing?.createdAt ?? new Date(),
    };
    this.users.set(user.id, user);
    this.tokens.set(user.id, input.encryptedToken);
    return user;
  }

  async findById(id: number): Promise<User | null> {
    return this.users.get(id) ?? null;
  }

  async getEncryptedToken(id: number): Promise<string | null> {
    return this.tokens.get(id) ?? null;
  }
}

export function fakeGithubClient(overrides: Partial<GithubOAuthClient> = {}): GithubOAuthClient {
  return {
    exchangeCode: async () => FAKE_GITHUB_TOKEN,
    fetchUser: async () => FAKE_GITHUB_USER,
    ...overrides,
  };
}

export function makeRepo(overrides: Partial<Repo> = {}): Repo {
  return {
    id: 1,
    owner: 'acme',
    name: 'widget',
    githubId: null,
    language: null,
    lastSyncedAt: null,
    ...overrides,
  };
}

export function makeSnapshot(overrides: Partial<Snapshot> = {}): Snapshot {
  return {
    id: 10,
    repoId: 1,
    takenAt: new Date(),
    status: 'complete',
    facts: {},
    llmOutput: null,
    overallScore: 70,
    subScores: null,
    promptVersion: null,
    model: null,
    ...overrides,
  };
}

export function makeWatchedRepo(overrides: Partial<WatchedRepo> = {}): WatchedRepo {
  return { id: 1, owner: 'acme', name: 'widget', ...overrides };
}

export function makeJob(overrides: Partial<Job> = {}): Job {
  return {
    id: 5,
    repoId: 1,
    userId: 1,
    status: 'queued',
    error: null,
    snapshotId: null,
    createdAt: new Date(),
    finishedAt: null,
    ...overrides,
  };
}

/** vi.fn-backed stores with harmless defaults; tests override what they care about. */
export function fakeStores() {
  const repos = {
    upsert: vi.fn<RepoStore['upsert']>(async (slug) => makeRepo(slug)),
    findBySlug: vi.fn<RepoStore['findBySlug']>(async () => null),
    findById: vi.fn<RepoStore['findById']>(async () => null),
    markSynced: vi.fn<RepoStore['markSynced']>(async () => undefined),
  } satisfies RepoStore;
  const snapshots = {
    create: vi.fn<SnapshotStore['create']>(async () => 10),
    saveAnalysis: vi.fn<SnapshotStore['saveAnalysis']>(async () => undefined),
    markFailed: vi.fn<SnapshotStore['markFailed']>(async () => undefined),
    findById: vi.fn<SnapshotStore['findById']>(async () => null),
    latestForRepo: vi.fn<SnapshotStore['latestForRepo']>(async () => null),
    listCompleteForRepo: vi.fn<SnapshotStore['listCompleteForRepo']>(async () => []),
  } satisfies SnapshotStore;
  const jobs = {
    create: vi.fn<JobStore['create']>(async (repoId, userId) => makeJob({ repoId, userId })),
    findById: vi.fn<JobStore['findById']>(async () => null),
    findInFlightForRepo: vi.fn<JobStore['findInFlightForRepo']>(async () => null),
    markActive: vi.fn<JobStore['markActive']>(async () => undefined),
    markDone: vi.fn<JobStore['markDone']>(async () => undefined),
    markFailed: vi.fn<JobStore['markFailed']>(async () => undefined),
    failInFlight: vi.fn<JobStore['failInFlight']>(async () => 0),
  } satisfies JobStore;
  const watchlist = {
    add: vi.fn<WatchlistStore['add']>(async () => undefined),
    remove: vi.fn<WatchlistStore['remove']>(async () => undefined),
    listForUser: vi.fn<WatchlistStore['listForUser']>(async () => []),
    distinctRepos: vi.fn<WatchlistStore['distinctRepos']>(async () => []),
  } satisfies WatchlistStore;
  const queue = {
    enqueue: vi.fn<AnalyzeQueue['enqueue']>(async () => undefined),
  } satisfies AnalyzeQueue;
  return { repos, snapshots, jobs, watchlist, queue };
}

// Overrides are limited to non-store deps so the vi.fn store types stay intact for tests.
export function makeTestDeps(
  overrides: { github?: GithubOAuthClient; rateLimiter?: AppDeps['rateLimiter'] } = {},
) {
  return {
    config: {
      isProduction: false,
      webOrigin: 'http://localhost:3000',
      jwtSecret: 't'.repeat(32),
      encryptionKey: randomBytes(32),
      github: {
        clientId: 'test-client',
        callbackUrl: 'http://localhost:4000/auth/github/callback',
      },
    },
    github: overrides.github ?? fakeGithubClient(),
    rateLimiter:
      overrides.rateLimiter ?? createMemoryRateLimiter({ limit: 100, windowSeconds: 3600 }),
    ...fakeStores(),
    users: new InMemoryUserStore(),
  } satisfies AppDeps;
}

/** supertest types headers loosely; this returns Set-Cookie values as a string array. */
export function getSetCookies(res: SupertestResponse): string[] {
  const raw: unknown = res.headers['set-cookie'];
  if (Array.isArray(raw)) return raw.filter((v): v is string => typeof v === 'string');
  return typeof raw === 'string' ? [raw] : [];
}

/** Finds "name=value" in Set-Cookie headers and returns the value. */
export function cookieValue(cookies: string[], name: string): string | undefined {
  const match = cookies.find((c) => c.startsWith(`${name}=`));
  return match?.split(';')[0]?.slice(name.length + 1);
}
