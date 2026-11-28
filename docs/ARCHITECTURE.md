# Architecture

RepoScope is a small monorepo: a Next.js web app, an Express API, and a BullMQ worker that
shares the API's code. PostgreSQL stores everything; Redis carries the job queue and rate limits.

```mermaid
flowchart LR
  subgraph Browser
    W[Next.js web<br/>Vercel]
  end
  subgraph Render
    A[Express API<br/>server.ts]
    K[(Redis<br/>BullMQ + rate limits)]
    WK[Worker<br/>worker.ts + node-cron]
    DB[(PostgreSQL<br/>JSONB snapshots)]
  end
  GH[GitHub<br/>OAuth, GraphQL, REST]
  LLM[LLM API<br/>Groq, Gemini fallback]

  W -- "fetch, credentials: include" --> A
  W -- "/auth/github redirect" --> GH
  A -- "OAuth code exchange" --> GH
  A -- "enqueue analyze-repo" --> K
  A <--> DB
  K --> WK
  WK -- "facts (user token)" --> GH
  WK -- "facts JSON -> scores" --> LLM
  WK --> DB
  README[README badge] -- "GET /badge/o/r.svg" --> A
```

## Request flow: analyzing a repo

1. The web app calls `POST /repos/analyze {repo}`; the user is identified by the JWT cookie.
2. The API upserts the `repos` row. A finished snapshot under 6 hours old is returned as-is.
   If a job for the repo is already queued or running, its id is returned (one job per repo).
3. Otherwise the per-user rate limit (Redis, fixed window) is checked, a `jobs` row is created
   and a BullMQ job is enqueued. The client polls `GET /jobs/:id` every 2 seconds.
4. The worker marks the job `active`, decrypts the user's GitHub token, and **collects facts**
   (`apps/api/src/github`). The REST calls use ETags; all calls slow down when
   `x-ratelimit-remaining` gets low.
5. If there's too little activity (`insufficient_data`), the snapshot is saved without an LLM call.
6. Otherwise the snapshot is saved as `facts_ready`, the **LLM scores it**
   (`apps/api/src/llm`), the reply is validated with zod (one retry), and the snapshot becomes
   `complete` (or `failed`). The job ends `done` / `failed`.

## Design decisions

| Decision                                    | Why                                                                                                                                                        |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Code collects facts; the LLM scores         | No hand-tuned weights to argue about. Facts are reproducible and testable; scoring logic lives in a versioned prompt (`prompt_version` on every snapshot). |
| Every claim cites metric names              | Keeps the LLM honest and lets the UI link insights to the facts table. Unknown names fail validation.                                                      |
| Medians over a 90-day window, bots excluded | Robust to outliers and to dependabot/renovate noise.                                                                                                       |
| New contributors detected via search        | `authorAssociation` is computed at query time, so a newcomer whose PR merged already reads `CONTRIBUTOR`.                                                  |
| Worker lives in the API package             | Same stores, crypto and GitHub client; deployed as a separate process.                                                                                     |
| JSONB for facts and LLM output              | The facts shape can evolve; responses are re-validated against shared zod schemas on read.                                                                 |
| Plain SQL migrations + tiny runner          | Readable schema, transactional per file, advisory lock against concurrent deploys.                                                                         |
| Tokens encrypted with AES-256-GCM           | A database leak alone doesn't expose GitHub tokens.                                                                                                        |

## Code map

```
apps/api/src
  server.ts / worker.ts     process entry points
  app.ts                    Express app (routes wired with injected deps)
  auth/                     OAuth, JWT session, crypto, middleware
  github/                   http (ETag, backoff) -> fetcher -> raw -> metrics -> facts
  llm/                      LLMClient, Anthropic + OpenAI-compatible (Groq/Gemini) providers, fallback, prompts/analyze.v1.ts, score.ts
  analysis/                 requestAnalysis (cache/dedupe/limit), processJob, refreshWatchlist
  queue/                    BullMQ queue, Redis rate limiter
  db/                       pool, migration runner, one store per table
  routes/                   repos, jobs, compare, badge, watchlist
packages/shared/src         zod schemas: facts, analysis, API contracts, statuses
apps/web/src
  app/                      pages: /, /repo/[o]/[n], /r/[o]/[n] (SSR), /compare, /watchlist
  components/report/        gauge, bars, insights, metrics table, trend chart
  lib/                      API client, job polling, formatters
```
