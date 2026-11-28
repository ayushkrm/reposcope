import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';

export interface CronConfig {
  /** Shared secret the scheduler sends as `Authorization: Bearer <secret>`. */
  secret: string;
  refreshWatchlist: () => Promise<{ queued: number; failed: number }>;
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Lets an external scheduler (e.g. a GitHub Actions cron) trigger the nightly refresh. Needed
 * on hosts where the service sleeps when idle, so an in-process timer would never fire.
 */
export function createInternalRouter(cron: CronConfig): Router {
  const router = Router();

  router.post('/internal/refresh-watchlist', async (req, res) => {
    const header = req.get('authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
    if (!token || !safeEqual(token, cron.secret)) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }
    const result = await cron.refreshWatchlist();
    console.log(`[cron] watchlist refresh: ${result.queued} queued, ${result.failed} failed`);
    res.json(result);
  });

  return router;
}
