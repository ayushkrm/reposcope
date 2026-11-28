import type { Pool } from 'pg';
import type { JobStatus } from '@reposcope/shared';

export interface Job {
  id: number;
  repoId: number;
  userId: number | null;
  status: JobStatus;
  error: string | null;
  snapshotId: number | null;
  createdAt: Date;
  finishedAt: Date | null;
}

export interface JobStore {
  create(repoId: number, userId: number | null): Promise<Job>;
  findById(id: number): Promise<Job | null>;
  findInFlightForRepo(repoId: number): Promise<Job | null>;
  markActive(id: number): Promise<void>;
  markDone(id: number, snapshotId: number): Promise<void>;
  markFailed(id: number, error: string, snapshotId: number | null): Promise<void>;
  /** Fails every queued/active job. Only safe when this process is the sole job runner. */
  failInFlight(error: string): Promise<number>;
}

interface JobRow {
  id: number;
  repo_id: number;
  user_id: number | null;
  status: JobStatus;
  error: string | null;
  snapshot_id: number | null;
  created_at: Date;
  finished_at: Date | null;
}

const COLUMNS = 'id, repo_id, user_id, status, error, snapshot_id, created_at, finished_at';

/**
 * A job still queued/active after this long was lost (worker crash, restart, or a serverless
 * function that timed out). It no longer blocks new requests and is reported as failed.
 * Real analyses finish in well under a minute, retries included.
 */
export const STALE_JOB_MS = 10 * 60 * 1000;
const IN_FLIGHT_MAX_AGE = `${STALE_JOB_MS / 1000} seconds`;

function toJob(row: JobRow): Job {
  return {
    id: row.id,
    repoId: row.repo_id,
    userId: row.user_id,
    status: row.status,
    error: row.error,
    snapshotId: row.snapshot_id,
    createdAt: row.created_at,
    finishedAt: row.finished_at,
  };
}

export function createJobStore(pool: Pool): JobStore {
  return {
    async create(repoId, userId) {
      const { rows } = await pool.query<JobRow>(
        `INSERT INTO jobs (repo_id, user_id) VALUES ($1, $2) RETURNING ${COLUMNS}`,
        [repoId, userId],
      );
      const row = rows[0];
      if (!row) throw new Error('Job insert returned no row');
      return toJob(row);
    },

    async findById(id) {
      const { rows } = await pool.query<JobRow>(`SELECT ${COLUMNS} FROM jobs WHERE id = $1`, [id]);
      return rows[0] ? toJob(rows[0]) : null;
    },

    async findInFlightForRepo(repoId) {
      const { rows } = await pool.query<JobRow>(
        `SELECT ${COLUMNS} FROM jobs
         WHERE repo_id = $1 AND status IN ('queued', 'active')
           AND created_at > now() - interval '${IN_FLIGHT_MAX_AGE}'
         ORDER BY created_at DESC LIMIT 1`,
        [repoId],
      );
      return rows[0] ? toJob(rows[0]) : null;
    },

    async markActive(id) {
      await pool.query(`UPDATE jobs SET status = 'active', error = NULL WHERE id = $1`, [id]);
    },

    async markDone(id, snapshotId) {
      await pool.query(
        `UPDATE jobs SET status = 'done', snapshot_id = $2, error = NULL, finished_at = now()
         WHERE id = $1`,
        [id, snapshotId],
      );
    },

    async markFailed(id, error, snapshotId) {
      await pool.query(
        `UPDATE jobs SET status = 'failed', error = $2,
           snapshot_id = COALESCE($3, snapshot_id), finished_at = now()
         WHERE id = $1`,
        [id, error.slice(0, 1000), snapshotId],
      );
    },

    async failInFlight(error) {
      const { rowCount } = await pool.query(
        `UPDATE jobs SET status = 'failed', error = $1, finished_at = now()
         WHERE status IN ('queued', 'active')`,
        [error.slice(0, 1000)],
      );
      return rowCount ?? 0;
    },
  };
}
