import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import {
  CompareResponseSchema,
  JobStatusResponseSchema,
  RepoReportResponseSchema,
  WatchlistResponseSchema,
} from '@reposcope/shared';
import { createApp } from '../app';
import { SESSION_COOKIE, signSession } from '../auth/session';
import { createMemoryRateLimiter } from '../queue/rateLimiter';
import { makeJob, makeRepo, makeSnapshot, makeTestDeps } from '../test/fakes';
import { sufficientFacts, validAnalysis } from '../test/factsFixture';

function authed(deps: ReturnType<typeof makeTestDeps>, userId = 1): string[] {
  return [`${SESSION_COOKIE}=${signSession(userId, deps.config.jwtSecret)}`];
}

const completeSnapshot = makeSnapshot({
  id: 10,
  facts: sufficientFacts,
  llmOutput: validAnalysis,
  overallScore: 74,
  subScores: { activity: 78, responsiveness: 70, newcomerFriendliness: 68 },
});

describe('POST /repos/analyze', () => {
  it('requires auth', async () => {
    const res = await request(createApp(makeTestDeps()))
      .post('/repos/analyze')
      .send({ repo: 'a/b' });
    expect(res.status).toBe(401);
  });

  it('validates the repo slug', async () => {
    const deps = makeTestDeps();
    const res = await request(createApp(deps))
      .post('/repos/analyze')
      .set('Cookie', authed(deps))
      .send({ repo: 'not a repo' });
    expect(res.status).toBe(400);
  });

  it('enqueues and returns 202 with a jobId', async () => {
    const deps = makeTestDeps();
    const res = await request(createApp(deps))
      .post('/repos/analyze')
      .set('Cookie', authed(deps))
      .send({ repo: 'https://github.com/Acme/Widget' });
    expect(res.status).toBe(202);
    expect(res.body).toEqual({ kind: 'queued', jobId: 5 });
    expect(deps.repos.upsert).toHaveBeenCalledWith({ owner: 'acme', name: 'widget' });
  });

  it('returns 200 with a cached snapshot', async () => {
    const deps = makeTestDeps();
    deps.snapshots.latestForRepo.mockResolvedValue(makeSnapshot({ id: 77 }));
    const res = await request(createApp(deps))
      .post('/repos/analyze')
      .set('Cookie', authed(deps))
      .send({ repo: 'acme/widget' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ kind: 'cached', snapshotId: 77 });
  });

  it('returns 429 with Retry-After when rate limited', async () => {
    const deps = makeTestDeps({
      rateLimiter: createMemoryRateLimiter({ limit: 0, windowSeconds: 60 }),
    });
    const res = await request(createApp(deps))
      .post('/repos/analyze')
      .set('Cookie', authed(deps))
      .send({ repo: 'acme/widget' });
    expect(res.status).toBe(429);
    expect(res.headers['retry-after']).toBeDefined();
  });
});

describe('GET /jobs/:id', () => {
  it('returns status and snapshot id', async () => {
    const deps = makeTestDeps();
    deps.jobs.findById.mockResolvedValue(makeJob({ status: 'done', snapshotId: 10 }));
    const res = await request(createApp(deps)).get('/jobs/5').set('Cookie', authed(deps));
    expect(JobStatusResponseSchema.parse(res.body)).toEqual({
      status: 'done',
      snapshotId: 10,
      error: null,
    });
  });

  it('reports a job stuck in flight past the stale limit as failed, and records it', async () => {
    const deps = makeTestDeps();
    const createdAt = new Date(Date.now() - 11 * 60 * 1000);
    deps.jobs.findById.mockResolvedValue(makeJob({ id: 5, status: 'active', createdAt }));
    const res = await request(createApp(deps)).get('/jobs/5').set('Cookie', authed(deps));
    expect(JobStatusResponseSchema.parse(res.body).status).toBe('failed');
    expect(deps.jobs.markFailed).toHaveBeenCalledWith(
      5,
      expect.stringMatching(/interrupted/),
      null,
    );
  });

  it('keeps reporting a recent in-flight job as is', async () => {
    const deps = makeTestDeps();
    deps.jobs.findById.mockResolvedValue(makeJob({ status: 'active', createdAt: new Date() }));
    const res = await request(createApp(deps)).get('/jobs/5').set('Cookie', authed(deps));
    expect(JobStatusResponseSchema.parse(res.body).status).toBe('active');
    expect(deps.jobs.markFailed).not.toHaveBeenCalled();
  });

  it('404s for unknown or malformed ids', async () => {
    const deps = makeTestDeps();
    expect(
      (await request(createApp(deps)).get('/jobs/999').set('Cookie', authed(deps))).status,
    ).toBe(404);
    expect(
      (await request(createApp(deps)).get('/jobs/abc').set('Cookie', authed(deps))).status,
    ).toBe(404);
  });
});

describe('GET /repos/:owner/:name', () => {
  it('returns the latest snapshot publicly', async () => {
    const deps = makeTestDeps();
    deps.repos.findBySlug.mockResolvedValue(makeRepo());
    deps.snapshots.latestForRepo.mockResolvedValue(completeSnapshot);
    const res = await request(createApp(deps)).get('/repos/acme/widget');
    const body = RepoReportResponseSchema.parse(res.body);
    expect(body.snapshot?.analysis?.overall).toBe(74);
    expect(body.snapshot?.facts.status).toBe('ok');
  });

  it('404s for repos never analyzed', async () => {
    expect((await request(createApp(makeTestDeps())).get('/repos/acme/nothing')).status).toBe(404);
  });
});

describe('GET /repos/:owner/:name/snapshots', () => {
  it('returns trend points for complete snapshots', async () => {
    const deps = makeTestDeps();
    deps.repos.findBySlug.mockResolvedValue(makeRepo());
    deps.snapshots.listCompleteForRepo.mockResolvedValue([
      completeSnapshot,
      { ...completeSnapshot, id: 11 },
    ]);
    const res = await request(createApp(deps)).get('/repos/acme/widget/snapshots');
    expect(res.body.points).toHaveLength(2);
  });
});

describe('GET /compare', () => {
  it('requires 2-3 valid repos', async () => {
    const app = createApp(makeTestDeps());
    expect((await request(app).get('/compare?repos=a/b')).status).toBe(400);
    expect((await request(app).get('/compare?repos=a/b,c/d,e/f,g/h')).status).toBe(400);
    expect((await request(app).get('/compare?repos=a/b,not-valid')).status).toBe(400);
  });

  it('returns latest snapshots (or null) per repo', async () => {
    const deps = makeTestDeps();
    deps.repos.findBySlug.mockImplementation(async (slug) =>
      slug.name === 'widget' ? makeRepo() : null,
    );
    deps.snapshots.latestForRepo.mockResolvedValue(completeSnapshot);
    const res = await request(createApp(deps)).get('/compare?repos=acme/widget,acme/other');
    const body = CompareResponseSchema.parse(res.body);
    expect(body.repos[0]?.snapshot?.overallScore).toBe(74);
    expect(body.repos[1]?.snapshot).toBeNull();
  });
});

describe('GET /badge/:owner/:repo.svg', () => {
  // Supertest (superagent) parses image/* responses into a Buffer on res.body and leaves
  // res.text undefined, so decode the body ourselves before asserting on the SVG markup.
  function svgText(res: request.Response): string {
    expect(Buffer.isBuffer(res.body)).toBe(true);
    return (res.body as Buffer).toString('utf8');
  }

  it('returns a cached SVG with the score', async () => {
    const deps = makeTestDeps();
    deps.repos.findBySlug.mockResolvedValue(makeRepo());
    deps.snapshots.listCompleteForRepo.mockResolvedValue([completeSnapshot]);
    const res = await request(createApp(deps)).get('/badge/acme/widget.svg');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/image\/svg\+xml/);
    expect(res.headers['cache-control']).toMatch(/max-age=3600/);
    expect(svgText(res)).toContain('74/100');
  });

  it('keeps the last complete score when the latest refresh failed', async () => {
    const deps = makeTestDeps();
    deps.repos.findBySlug.mockResolvedValue(makeRepo());
    deps.snapshots.latestForRepo.mockResolvedValue(
      makeSnapshot({ id: 11, status: 'failed', overallScore: null }),
    );
    deps.snapshots.listCompleteForRepo.mockResolvedValue([
      makeSnapshot({ id: 9, overallScore: 82 }),
    ]);
    const res = await request(createApp(deps)).get('/badge/acme/widget.svg');
    expect(res.status).toBe(200);
    expect(svgText(res)).toContain('82/100');
    expect(deps.snapshots.listCompleteForRepo).toHaveBeenCalledWith(1, 1);
  });

  it('returns a "not analyzed" badge instead of a 404', async () => {
    const res = await request(createApp(makeTestDeps())).get('/badge/acme/unknown.svg');
    expect(res.status).toBe(200);
    expect(svgText(res)).toContain('not analyzed');
  });
});

describe('watchlist', () => {
  it('requires auth', async () => {
    expect((await request(createApp(makeTestDeps())).get('/watchlist')).status).toBe(401);
  });

  it('adds, lists and removes', async () => {
    const deps = makeTestDeps();
    const app = createApp(deps);
    deps.repos.findById.mockResolvedValue(makeRepo({ id: 3 }));
    deps.watchlist.listForUser.mockResolvedValue([
      {
        repoId: 3,
        owner: 'acme',
        name: 'widget',
        latestScore: 80,
        previousScore: 75,
        latestTakenAt: new Date(),
      },
    ]);

    const add = await request(app)
      .post('/watchlist')
      .set('Cookie', authed(deps, 7))
      .send({ repoId: 3 });
    expect(add.status).toBe(201);
    expect(deps.watchlist.add).toHaveBeenCalledWith(7, 3);

    const list = await request(app).get('/watchlist').set('Cookie', authed(deps, 7));
    expect(WatchlistResponseSchema.parse(list.body).items[0]?.latestScore).toBe(80);

    const del = await request(app).delete('/watchlist/3').set('Cookie', authed(deps, 7));
    expect(del.status).toBe(204);
    expect(deps.watchlist.remove).toHaveBeenCalledWith(7, 3);
  });

  it('404s when adding an unknown repo', async () => {
    const deps = makeTestDeps();
    const res = await request(createApp(deps))
      .post('/watchlist')
      .set('Cookie', authed(deps))
      .send({ repoId: 999 });
    expect(res.status).toBe(404);
  });
});

describe('POST /internal/refresh-watchlist', () => {
  const secret = 'x'.repeat(40);

  function appWithCron() {
    const deps = makeTestDeps();
    const refreshWatchlist = vi.fn(async () => ({ queued: 3, failed: 0 }));
    return { app: createApp({ ...deps, cron: { secret, refreshWatchlist } }), refreshWatchlist };
  }

  it('is not mounted without a cron secret', async () => {
    const res = await request(createApp(makeTestDeps())).post('/internal/refresh-watchlist');
    expect(res.status).toBe(404);
  });

  it('rejects a missing or wrong secret', async () => {
    const { app, refreshWatchlist } = appWithCron();
    expect((await request(app).post('/internal/refresh-watchlist')).status).toBe(401);
    const wrong = await request(app)
      .post('/internal/refresh-watchlist')
      .set('Authorization', `Bearer ${'y'.repeat(40)}`);
    expect(wrong.status).toBe(401);
    expect(refreshWatchlist).not.toHaveBeenCalled();
  });

  it('accepts GET as sent by Vercel Cron', async () => {
    const { app, refreshWatchlist } = appWithCron();
    const res = await request(app)
      .get('/internal/refresh-watchlist')
      .set('Authorization', `Bearer ${secret}`);
    expect(res.status).toBe(200);
    expect(refreshWatchlist).toHaveBeenCalledTimes(1);
  });

  it('runs the refresh with the right secret', async () => {
    const { app, refreshWatchlist } = appWithCron();
    const res = await request(app)
      .post('/internal/refresh-watchlist')
      .set('Authorization', `Bearer ${secret}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ queued: 3, failed: 0 });
    expect(refreshWatchlist).toHaveBeenCalledTimes(1);
  });
});
