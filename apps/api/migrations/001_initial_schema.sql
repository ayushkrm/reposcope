-- Initial schema. Owner/name are stored lowercase by app code because GitHub treats them
-- case-insensitively; that keeps UNIQUE (owner, name) meaningful.

CREATE TABLE users (
  id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  github_id   BIGINT      NOT NULL UNIQUE,
  username    TEXT        NOT NULL,
  avatar_url  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE repos (
  id              INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner           TEXT        NOT NULL,
  name            TEXT        NOT NULL,
  -- Nullable: a repo row can exist (e.g. seeded or just requested) before its first sync.
  github_id       BIGINT      UNIQUE,
  language        TEXT,
  last_synced_at  TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (owner, name)
);

-- One row per analysis run. facts = raw GitHub data we collected; llm_output = the full
-- validated LLM response. overall_score/sub_scores are copied out for cheap querying/charts.
CREATE TABLE snapshots (
  id              INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  repo_id         INTEGER     NOT NULL REFERENCES repos (id) ON DELETE CASCADE,
  taken_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  facts           JSONB       NOT NULL,
  llm_output      JSONB,
  overall_score   SMALLINT    CHECK (overall_score BETWEEN 0 AND 100),
  sub_scores      JSONB,
  prompt_version  TEXT,
  model           TEXT,
  status          TEXT        NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'complete', 'failed'))
);

-- Serves "latest snapshot for a repo" and trend charts (newest first).
CREATE INDEX snapshots_repo_id_taken_at_idx ON snapshots (repo_id, taken_at DESC);

CREATE TABLE watchlist (
  user_id     INTEGER     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  repo_id     INTEGER     NOT NULL REFERENCES repos (id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, repo_id)
);

-- The PK covers lookups by user; this covers "who watches this repo" for scheduled refreshes.
CREATE INDEX watchlist_repo_id_idx ON watchlist (repo_id);

CREATE TABLE jobs (
  id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  repo_id      INTEGER     NOT NULL REFERENCES repos (id) ON DELETE CASCADE,
  -- Nullable: cron-triggered refreshes have no requesting user.
  user_id      INTEGER     REFERENCES users (id) ON DELETE SET NULL,
  status       TEXT        NOT NULL DEFAULT 'queued'
               CHECK (status IN ('queued', 'running', 'succeeded', 'failed')),
  error        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at  TIMESTAMPTZ
);

CREATE INDEX jobs_repo_id_created_at_idx ON jobs (repo_id, created_at DESC);
