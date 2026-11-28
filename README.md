# RepoScope

An open-source health analyzer for GitHub repositories. Sign in with GitHub, paste `owner/name`,
and get an evidence-backed report in under a minute.

<!-- Screenshots: replace these placeholders once the app is deployed. -->
<!-- ![Report page](docs/screenshots/report.png) -->
<!-- ![Compare view](docs/screenshots/compare.png) -->

## Features

- **Health score (0–100)** with **Activity**, **Responsiveness** and **Newcomer-friendliness** sub-scores
- **Insights:** a verdict plus strengths, risks and suggestions. Every claim cites the measured facts it relies on
- **Facts table:** median PR merge time, median first maintainer response, issue close ratio,
  commits per week, top-contributor share, first-time contributor merge rate, stale ratios,
  good-first-issues, and docs presence (90-day window, bots excluded)
- **Trend charts:** watched repos are re-analyzed nightly (02:00 UTC)
- **Compare** 2–3 repos side by side
- **Watchlist** with score-change indicators
- **Public share page** (`/r/owner/name`, server-rendered with OpenGraph tags) and an **SVG badge** for your README

```md
[![RepoScope health](https://YOUR-API/badge/owner/name.svg)](https://YOUR-WEB/r/owner/name)
```

## How scoring works

There are no hand-coded weights. The code only collects **facts** from the GitHub GraphQL and
REST APIs. An LLM scores the repo from those facts and explains its reasoning, returning strict
JSON that is validated with [zod](https://zod.dev) (one retry, then the snapshot is marked failed).
Repos with fewer than 10 PRs and 10 issues in the window get an `insufficient_data` report
and no LLM call. Each snapshot stores the model and prompt version that produced it.
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Monorepo layout

```
apps/web         Next.js (App Router) + React + Tailwind + Recharts      -> Vercel
apps/api         Express API (src/server.ts) + BullMQ worker (src/worker.ts) -> Render
packages/shared  zod schemas and types used by both
```

## Local setup

Requirements: Node.js 20.11+ (22 recommended), npm 10+, Docker.

```bash
npm install
cp apps/api/.env.example apps/api/.env          # fill in the values (see below)
cp apps/web/.env.example apps/web/.env.local
npm run db:up        # Postgres + Redis via docker compose
npm run db:migrate
npm run db:seed      # one demo repo row
npm run dev          # shared (watch) + api :4000 + worker + web :3000
```

1. Create a GitHub OAuth App at https://github.com/settings/developers with callback
   `http://localhost:4000/auth/github/callback`, and put its client id/secret in `apps/api/.env`.
2. Generate secrets:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"  # JWT_SECRET
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"  # TOKEN_ENCRYPTION_KEY
   ```
3. Add an LLM API key (`LLM_API_KEY`) for the worker: Groq, Gemini or Anthropic (`LLM_PROVIDER`).
   Optionally set a second provider as a fallback (`LLM_FALLBACK_*`).

Useful commands:

| Command                                         | What it does                                                                     |
| ----------------------------------------------- | -------------------------------------------------------------------------------- |
| `npm run facts -- owner/name`                   | Print the Facts JSON for a repo (needs `GITHUB_TOKEN`)                           |
| `npm run cron:watchlist`                        | Run the nightly watchlist refresh now                                            |
| `npm run seed:demo`                             | Queue analyses of 10 popular repos (needs `GITHUB_FALLBACK_TOKEN` on the worker) |
| `npm run lint` / `typecheck` / `test` / `build` | What CI runs                                                                     |

## Environment variables

### API and worker (`apps/api/.env`)

| Variable                      | Used by   | Required      | Description                                                                                  |
| ----------------------------- | --------- | ------------- | -------------------------------------------------------------------------------------------- |
| `NODE_ENV`                    | both      | no            | `development` / `test` / `production`. In production, cookies are `Secure; SameSite=None`.   |
| `PORT`                        | api       | no            | Default `4000`.                                                                              |
| `DATABASE_URL`                | both      | yes           | Postgres connection string.                                                                  |
| `REDIS_URL`                   | both      | no            | Set: BullMQ queue + separate worker. Unset: the API runs analyses in-process (one instance). |
| `CRON_SECRET`                 | api       | no            | 32+ chars. Enables `POST /internal/refresh-watchlist` for an external scheduler.             |
| `WEB_ORIGIN`                  | api       | yes in prod   | Exact web origin for CORS and the post-login redirect, no trailing slash.                    |
| `GITHUB_CLIENT_ID`            | api       | yes           | GitHub OAuth App client id.                                                                  |
| `GITHUB_CLIENT_SECRET`        | api       | yes           | GitHub OAuth App secret.                                                                     |
| `GITHUB_CALLBACK_URL`         | api       | yes in prod   | `https://<api>/auth/github/callback`; must match the OAuth App.                              |
| `JWT_SECRET`                  | api       | yes           | 32+ characters; signs the session cookie.                                                    |
| `TOKEN_ENCRYPTION_KEY`        | both      | yes           | 32 random bytes, base64. **Must be identical on api and worker.**                            |
| `ANALYZE_RATE_LIMIT_PER_HOUR` | api       | no            | Per-user analyses per hour (default 10).                                                     |
| `LLM_PROVIDER`                | worker    | no            | `anthropic` (default), `groq` or `gemini`.                                                   |
| `LLM_MODEL`                   | worker    | no            | Defaults per provider: `claude-opus-5-5`, `openai/gpt-oss-120b`, `gemini-3.5-flash`.         |
| `LLM_API_KEY`                 | worker    | yes           | API key for `LLM_PROVIDER`.                                                                  |
| `LLM_FALLBACK_PROVIDER`       | worker    | no            | Second provider, tried when the primary one errors out (outage, quota, refusal).             |
| `LLM_FALLBACK_MODEL`          | worker    | no            | Defaults per provider, as for `LLM_MODEL`.                                                   |
| `LLM_FALLBACK_API_KEY`        | worker    | with fallback | API key for `LLM_FALLBACK_PROVIDER`.                                                         |
| `GITHUB_FALLBACK_TOKEN`       | worker    | recommended   | Token for system jobs (cron, demo seed). A read-only fine-grained PAT is enough.             |
| `WORKER_CONCURRENCY`          | worker    | no            | Parallel analyses (default 2).                                                               |
| `GITHUB_TOKEN`                | facts CLI | dev only      | Token for `npm run facts`.                                                                   |

### Web (`apps/web/.env.local`, or Vercel project settings)

| Variable               | Description                                                                  |
| ---------------------- | ---------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL`  | Public API URL, e.g. `https://reposcope-api.onrender.com`                    |
| `NEXT_PUBLIC_SITE_URL` | Public web URL, e.g. `https://reposcope.vercel.app` (badge links, OpenGraph) |

## Deployment

### Free: everything on Vercel (default)

| Piece           | Vercel project                           | Notes                                                                                                                                                       |
| --------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web             | root directory `apps/web`                | [apps/web/vercel.json](apps/web/vercel.json)                                                                                                                |
| API             | root directory `apps/api`                | [apps/api/vercel.json](apps/api/vercel.json): one function serves the Express app; analyses run after the response via `waitUntil`; migrations run at build |
| Postgres        | API project → Storage → Neon (free)      | Sets `DATABASE_URL` automatically                                                                                                                           |
| Nightly refresh | Vercel Cron (in the API's `vercel.json`) | Needs `CRON_SECRET` (32+ chars) on the API project                                                                                                          |

No Redis or worker is needed. A job that is still in flight after 10 minutes is reported as failed.

### Other hosts

- [render.yaml](render.yaml): one free Render web service (in-process analyses) + Neon. Use
  [nightly-refresh.yml](.github/workflows/nightly-refresh.yml) for the nightly refresh.
- [render.paid.yaml](render.paid.yaml): API + separate BullMQ worker + Render Postgres + Redis.

The web and API run on different sites, so the session cookie is `SameSite=None; Secure`.
Browsers that block third-party cookies (Safari, some Chrome setups) will drop it. Serving both
from one parent domain (`app.example.com` + `api.example.com`) avoids that.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and [ROADMAP.md](ROADMAP.md).

## License

[MIT](LICENSE)
