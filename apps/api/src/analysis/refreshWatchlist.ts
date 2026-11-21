import type { WatchlistStore } from '../db/watchlist';
import { requestAnalysis, type RequestAnalysisDeps } from './requestAnalysis';

export interface RefreshDeps extends RequestAnalysisDeps {
  watchlist: WatchlistStore;
}

/**
 * Makes sure every watched repo has an analysis queued. distinctRepos() dedupes across users
 * and requestAnalysis() reuses a job already in flight instead of adding another.
 */
export async function refreshWatchlist(
  deps: RefreshDeps,
): Promise<{ queued: number; failed: number }> {
  const repos = await deps.watchlist.distinctRepos();
  let queued = 0;
  let failed = 0;
  for (const repo of repos) {
    try {
      await requestAnalysis(deps, {
        slug: { owner: repo.owner, name: repo.name },
        userId: null,
        bypassCache: true,
      });
      queued++;
    } catch (err) {
      // One bad repo must not stop the rest of the nightly refresh.
      console.error(`[cron] failed to enqueue ${repo.owner}/${repo.name}`, err);
      failed++;
    }
  }
  return { queued, failed };
}
