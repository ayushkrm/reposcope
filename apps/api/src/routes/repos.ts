import { Router, type Request } from 'express';
import {
  AnalyzeRequestSchema,
  parseRepoSlug,
  type AnalyzeResponse,
  type CompareResponse,
  type JobStatusResponse,
  type RepoReportResponse,
  type RepoSlug,
} from '@reposcope/shared';
import { toRepoSummary, toSnapshotDto, toTrendPoint } from '../analysis/dto';
import { requestAnalysis } from '../analysis/requestAnalysis';
import { getAuthUserId, requireAuth } from '../auth/middleware';
import { STALE_JOB_MS } from '../db/jobs';
import { renderBadge } from '../badge/renderBadge';
import type { AppDeps } from '../deps';

const TREND_LIMIT = 90;

function slugFromParams(req: Request): RepoSlug | null {
  const { owner, name } = req.params;
  return owner && name ? parseRepoSlug(`${owner}/${name}`) : null;
}

export function createRepoRouter(deps: AppDeps): Router {
  const router = Router();
  const auth = requireAuth(deps.config.jwtSecret);

  router.post('/repos/analyze', auth, async (req, res) => {
    const body = AnalyzeRequestSchema.safeParse(req.body);
    const slug = body.success ? parseRepoSlug(body.data.repo) : null;
    if (!slug) {
      res.status(400).json({ error: 'invalid_repo', message: 'Expected "owner/name"' });
      return;
    }

    const result = await requestAnalysis(deps, { slug, userId: getAuthUserId(res) });
    if (result.kind === 'rate_limited') {
      res.set('Retry-After', String(result.retryAfterSeconds));
      res.status(429).json({
        error: 'rate_limited',
        message: `Too many analyses. Try again in ${Math.ceil(result.retryAfterSeconds / 60)} min.`,
      });
      return;
    }
    const body200: AnalyzeResponse = result;
    res.status(result.kind === 'queued' ? 202 : 200).json(body200);
  });

  router.get('/jobs/:id', auth, async (req, res) => {
    const id = Number(req.params.id);
    const job = Number.isInteger(id) && id > 0 ? await deps.jobs.findById(id) : null;
    if (!job) {
      res.status(404).json({ error: 'not_found' });
      return;
    }
    const inFlight = job.status === 'queued' || job.status === 'active';
    if (inFlight && Date.now() - job.createdAt.getTime() > STALE_JOB_MS) {
      // Lost job: tell the client to stop polling, and free the repo for a new analysis.
      const error = 'The analysis was interrupted. Please try again.';
      await deps.jobs.markFailed(job.id, error, null);
      const stale: JobStatusResponse = { status: 'failed', snapshotId: job.snapshotId, error };
      res.json(stale);
      return;
    }
    const body: JobStatusResponse = {
      status: job.status,
      snapshotId: job.snapshotId,
      error: job.error,
    };
    res.json(body);
  });

  // Public: repo health data is derived from public GitHub data (used by the share page too).
  router.get('/repos/:owner/:name', async (req, res) => {
    const slug = slugFromParams(req);
    const repo = slug ? await deps.repos.findBySlug(slug) : null;
    if (!repo) {
      res.status(404).json({ error: 'not_found', message: 'This repo has not been analyzed yet' });
      return;
    }
    const latest = await deps.snapshots.latestForRepo(repo.id);
    const body: RepoReportResponse = {
      repo: toRepoSummary(repo),
      snapshot: latest ? toSnapshotDto(latest) : null,
    };
    res.json(body);
  });

  router.get('/repos/:owner/:name/snapshots', async (req, res) => {
    const slug = slugFromParams(req);
    const repo = slug ? await deps.repos.findBySlug(slug) : null;
    if (!repo) {
      res.status(404).json({ error: 'not_found' });
      return;
    }
    const snapshots = await deps.snapshots.listCompleteForRepo(repo.id, TREND_LIMIT);
    res.json({ points: snapshots.map(toTrendPoint).filter((p) => p !== null) });
  });

  router.get('/compare', async (req, res) => {
    const raw = typeof req.query.repos === 'string' ? req.query.repos : '';
    const slugs = raw.split(',').map((s) => parseRepoSlug(s));
    const unique = [
      ...new Map(
        slugs.filter((s) => s !== null).map((s): [string, RepoSlug] => [`${s.owner}/${s.name}`, s]),
      ).values(),
    ];
    if (slugs.some((s) => s === null) || unique.length < 2 || unique.length > 3) {
      res.status(400).json({ error: 'invalid_repos', message: 'Pass 2-3 repos: ?repos=a/b,c/d' });
      return;
    }
    const repos = await Promise.all(
      unique.map(async (slug) => {
        const repo = await deps.repos.findBySlug(slug);
        const latest = repo ? await deps.snapshots.latestForRepo(repo.id) : null;
        return {
          owner: slug.owner,
          name: slug.name,
          snapshot: latest ? toSnapshotDto(latest) : null,
        };
      }),
    );
    const body: CompareResponse = { repos };
    res.json(body);
  });

  router.get('/badge/:owner/:file', async (req, res) => {
    const file = req.params.file ?? '';
    if (!file.endsWith('.svg')) {
      res.status(404).json({ error: 'not_found' });
      return;
    }
    const slug = parseRepoSlug(`${req.params.owner ?? ''}/${file.slice(0, -'.svg'.length)}`);
    const repo = slug ? await deps.repos.findBySlug(slug) : null;
    // Use the newest *complete* snapshot, so a failed or insufficient-data refresh doesn't
    // wipe a previously earned score off every README showing this badge.
    const [latestComplete] = repo ? await deps.snapshots.listCompleteForRepo(repo.id, 1) : [];
    const score = latestComplete?.overallScore ?? null;

    // Always a valid image (never a 404) so READMEs don't show a broken icon.
    res.set('Content-Type', 'image/svg+xml; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400');
    res.send(renderBadge(score));
  });

  return router;
}
