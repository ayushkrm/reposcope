import type { AnalyzeResponse, RepoSlug } from '@reposcope/shared';
import type { JobStore } from '../db/jobs';
import type { RepoStore } from '../db/repos';
import type { Snapshot, SnapshotStore } from '../db/snapshots';
import type { AnalyzeQueue } from '../queue/analyzeQueue';
import type { RateLimiter } from '../queue/rateLimiter';

export const CACHE_TTL_MS = 6 * 3_600_000;

export interface RequestAnalysisDeps {
  repos: RepoStore;
  snapshots: SnapshotStore;
  jobs: JobStore;
  queue: AnalyzeQueue;
  rateLimiter: RateLimiter;
}

export interface RequestAnalysisInput {
  slug: RepoSlug;
  /** Null for system-triggered refreshes (cron, demo seed): no rate limit applies. */
  userId: number | null;
  /** Cron refreshes always produce a new data point, even if one is recent. */
  bypassCache?: boolean;
  nowMs?: number;
}

export type RequestAnalysisResult =
  AnalyzeResponse | { kind: 'rate_limited'; retryAfterSeconds: number };

/** A recent finished result is reused; failed ones are not, so users can retry. */
export function isFresh(snapshot: Snapshot | null, nowMs: number): snapshot is Snapshot {
  if (!snapshot) return false;
  if (snapshot.status !== 'complete' && snapshot.status !== 'insufficient_data') return false;
  return nowMs - snapshot.takenAt.getTime() < CACHE_TTL_MS;
}

export async function requestAnalysis(
  deps: RequestAnalysisDeps,
  input: RequestAnalysisInput,
): Promise<RequestAnalysisResult> {
  const nowMs = input.nowMs ?? Date.now();
  const repo = await deps.repos.upsert(input.slug);

  if (!input.bypassCache) {
    const latest = await deps.snapshots.latestForRepo(repo.id);
    if (isFresh(latest, nowMs)) return { kind: 'cached', snapshotId: latest.id };
  }

  // Many users asking for the same repo at once share a single job.
  const inFlight = await deps.jobs.findInFlightForRepo(repo.id);
  if (inFlight) return { kind: 'queued', jobId: inFlight.id };

  // Counted only when real work is queued; cached answers are free.
  if (input.userId !== null) {
    const limit = await deps.rateLimiter.hit(`analyze:user:${input.userId}`);
    if (!limit.allowed) return { kind: 'rate_limited', retryAfterSeconds: limit.retryAfterSeconds };
  }

  const job = await deps.jobs.create(repo.id, input.userId);
  try {
    await deps.queue.enqueue({
      jobId: job.id,
      repoId: repo.id,
      owner: repo.owner,
      name: repo.name,
      userId: input.userId,
    });
  } catch (err) {
    // Don't leave a "queued" row that nothing will ever process.
    await deps.jobs.markFailed(job.id, 'Could not enqueue analysis', null);
    throw err;
  }
  return { kind: 'queued', jobId: job.id };
}
