import { Router } from 'express';
import { WatchlistAddRequestSchema, type WatchlistItem } from '@reposcope/shared';
import { getAuthUserId, requireAuth } from '../auth/middleware';
import type { AppDeps } from '../deps';

export function createWatchlistRouter(deps: AppDeps): Router {
  const router = Router();
  router.use('/watchlist', requireAuth(deps.config.jwtSecret));

  router.get('/watchlist', async (_req, res) => {
    const entries = await deps.watchlist.listForUser(getAuthUserId(res));
    const items: WatchlistItem[] = entries.map((e) => ({
      ...e,
      latestTakenAt: e.latestTakenAt?.toISOString() ?? null,
    }));
    res.json({ items });
  });

  router.post('/watchlist', async (req, res) => {
    const body = WatchlistAddRequestSchema.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: 'invalid_body', message: 'Expected { repoId: number }' });
      return;
    }
    const repo = await deps.repos.findById(body.data.repoId);
    if (!repo) {
      res.status(404).json({ error: 'not_found' });
      return;
    }
    await deps.watchlist.add(getAuthUserId(res), repo.id);
    res.status(201).json({ repoId: repo.id });
  });

  router.delete('/watchlist/:repoId', async (req, res) => {
    const repoId = Number(req.params.repoId);
    if (!Number.isInteger(repoId) || repoId <= 0) {
      res.status(400).json({ error: 'invalid_repo_id' });
      return;
    }
    await deps.watchlist.remove(getAuthUserId(res), repoId);
    res.status(204).end();
  });

  return router;
}
