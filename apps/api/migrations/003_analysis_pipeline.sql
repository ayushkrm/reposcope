-- Status values for the async pipeline (queued -> active -> done) and the snapshot lifecycle
-- (pending -> facts_ready -> complete | failed, or insufficient_data when the LLM is skipped).
-- Keep in sync with packages/shared/src/status.ts.

UPDATE jobs SET status = 'active' WHERE status = 'running';
UPDATE jobs SET status = 'done' WHERE status = 'succeeded';

ALTER TABLE jobs DROP CONSTRAINT jobs_status_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_status_check
  CHECK (status IN ('queued', 'active', 'done', 'failed'));

-- Lets GET /jobs/:id point the client at the snapshot the job produced.
ALTER TABLE jobs ADD COLUMN snapshot_id INTEGER REFERENCES snapshots (id) ON DELETE SET NULL;

-- Finds an in-flight job for a repo quickly, so concurrent requests share one job.
CREATE INDEX jobs_repo_id_in_flight_idx ON jobs (repo_id) WHERE status IN ('queued', 'active');

ALTER TABLE snapshots DROP CONSTRAINT snapshots_status_check;
ALTER TABLE snapshots ADD CONSTRAINT snapshots_status_check
  CHECK (status IN ('pending', 'facts_ready', 'insufficient_data', 'complete', 'failed'));
