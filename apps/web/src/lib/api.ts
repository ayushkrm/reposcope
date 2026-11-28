import type { z } from 'zod';
import {
  AnalyzeResponseSchema,
  ApiErrorSchema,
  CompareResponseSchema,
  JobStatusResponseSchema,
  MeResponseSchema,
  RepoReportResponseSchema,
  TrendResponseSchema,
  WatchlistResponseSchema,
  type AnalyzeResponse,
  type CompareResponse,
  type JobStatusResponse,
  type MeResponse,
  type RepoReportResponse,
  type RepoSlug,
  type TrendPoint,
  type WatchlistItem,
} from '@reposcope/shared';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

/** Full-page navigation (not fetch) because the OAuth flow bounces through github.com. */
export const LOGIN_URL = `${API_URL}/auth/github`;

/** Public source repository (footer and nav links). Links are hidden when unset. */
export const REPO_URL = process.env.NEXT_PUBLIC_REPO_URL ?? '';

/** Carries the HTTP status so the UI can show the right state (401 -> login, 404 -> empty). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

type FetchImpl = typeof fetch;

async function apiFetch<T>(
  path: string,
  schema: z.ZodType<T>,
  init: RequestInit = {},
  fetchImpl: FetchImpl = fetch,
): Promise<T> {
  let res: Response;
  try {
    // credentials: 'include' sends the httpOnly session cookie to the API's origin.
    res = await fetchImpl(`${API_URL}${path}`, {
      credentials: 'include',
      cache: 'no-store',
      ...init,
    });
  } catch {
    throw new ApiError(0, 'network_error', 'Could not reach the RepoScope API.');
  }
  if (!res.ok) {
    const body = ApiErrorSchema.safeParse(await res.json().catch(() => null));
    const code = body.success ? body.data.error : 'http_error';
    const message =
      body.success && body.data.message ? body.data.message : `Request failed (${res.status})`;
    throw new ApiError(res.status, code, message);
  }
  return schema.parse(await res.json());
}

const jsonInit = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});

/** Returns the signed-in user, or null when logged out. Throws on unexpected failures. */
export async function fetchMe(fetchImpl: FetchImpl = fetch): Promise<MeResponse | null> {
  try {
    return await apiFetch('/me', MeResponseSchema, {}, fetchImpl);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

export async function logout(fetchImpl: FetchImpl = fetch): Promise<void> {
  const res = await fetchImpl(`${API_URL}/auth/logout`, { method: 'POST', credentials: 'include' });
  if (!res.ok) throw new Error(`POST /auth/logout failed with HTTP ${res.status}`);
}

export function analyzeRepo(repo: string, fetchImpl?: FetchImpl): Promise<AnalyzeResponse> {
  return apiFetch('/repos/analyze', AnalyzeResponseSchema, jsonInit('POST', { repo }), fetchImpl);
}

export function getJob(jobId: number, fetchImpl?: FetchImpl): Promise<JobStatusResponse> {
  return apiFetch(`/jobs/${jobId}`, JobStatusResponseSchema, {}, fetchImpl);
}

const repoPath = (slug: RepoSlug) =>
  `/repos/${encodeURIComponent(slug.owner)}/${encodeURIComponent(slug.name)}`;

/** Null when the repo has never been analyzed (404). */
export async function getRepoReport(
  slug: RepoSlug,
  init: RequestInit = {},
  fetchImpl?: FetchImpl,
): Promise<RepoReportResponse | null> {
  try {
    return await apiFetch(repoPath(slug), RepoReportResponseSchema, init, fetchImpl);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

export async function getTrend(slug: RepoSlug, fetchImpl?: FetchImpl): Promise<TrendPoint[]> {
  const body = await apiFetch(`${repoPath(slug)}/snapshots`, TrendResponseSchema, {}, fetchImpl);
  return body.points;
}

export async function getWatchlist(fetchImpl?: FetchImpl): Promise<WatchlistItem[]> {
  return (await apiFetch('/watchlist', WatchlistResponseSchema, {}, fetchImpl)).items;
}

export async function addToWatchlist(repoId: number): Promise<void> {
  const res = await fetch(`${API_URL}/watchlist`, {
    credentials: 'include',
    ...jsonInit('POST', { repoId }),
  });
  if (!res.ok) throw new ApiError(res.status, 'http_error', 'Could not add to watchlist');
}

export async function removeFromWatchlist(repoId: number): Promise<void> {
  const res = await fetch(`${API_URL}/watchlist/${repoId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) throw new ApiError(res.status, 'http_error', 'Could not remove from watchlist');
}

export function compareRepos(slugs: RepoSlug[], fetchImpl?: FetchImpl): Promise<CompareResponse> {
  const repos = slugs.map((s) => `${s.owner}/${s.name}`).join(',');
  return apiFetch(
    `/compare?repos=${encodeURIComponent(repos)}`,
    CompareResponseSchema,
    {},
    fetchImpl,
  );
}

export function badgeUrl(slug: RepoSlug): string {
  return `${API_URL}/badge/${slug.owner}/${slug.name}.svg`;
}

export function shareUrl(slug: RepoSlug): string {
  return `${SITE_URL}/r/${slug.owner}/${slug.name}`;
}

export function badgeMarkdown(slug: RepoSlug): string {
  return `[![RepoScope health](${badgeUrl(slug)})](${shareUrl(slug)})`;
}
