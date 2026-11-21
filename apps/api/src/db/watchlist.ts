import type { Pool } from 'pg';

export interface WatchlistEntry {
  repoId: number;
  owner: string;
  name: string;
  latestScore: number | null;
  previousScore: number | null;
  latestTakenAt: Date | null;
}

export interface WatchedRepo {
  id: number;
  owner: string;
  name: string;
}

export interface WatchlistStore {
  add(userId: number, repoId: number): Promise<void>;
  remove(userId: number, repoId: number): Promise<void>;
  listForUser(userId: number): Promise<WatchlistEntry[]>;
  /** Each watched repo once, no matter how many users watch it (cron dedupe). */
  distinctRepos(): Promise<WatchedRepo[]>;
}

interface EntryRow {
  repo_id: number;
  owner: string;
  name: string;
  scores: number[] | null;
  latest_taken_at: Date | null;
}

export function createWatchlistStore(pool: Pool): WatchlistStore {
  return {
    async add(userId, repoId) {
      await pool.query(
        `INSERT INTO watchlist (user_id, repo_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [userId, repoId],
      );
    },

    async remove(userId, repoId) {
      await pool.query(`DELETE FROM watchlist WHERE user_id = $1 AND repo_id = $2`, [
        userId,
        repoId,
      ]);
    },

    async listForUser(userId) {
      // The two newest complete scores give the change indicator in one query.
      const { rows } = await pool.query<EntryRow>(
        `SELECT r.id AS repo_id, r.owner, r.name, s.scores, s.latest_taken_at
         FROM watchlist w
         JOIN repos r ON r.id = w.repo_id
         LEFT JOIN LATERAL (
           SELECT array_agg(t.overall_score ORDER BY t.taken_at DESC) AS scores,
                  max(t.taken_at) AS latest_taken_at
           FROM (
             SELECT overall_score, taken_at FROM snapshots
             WHERE repo_id = r.id AND status = 'complete'
             ORDER BY taken_at DESC LIMIT 2
           ) t
         ) s ON true
         WHERE w.user_id = $1
         ORDER BY w.created_at DESC`,
        [userId],
      );
      return rows.map((row) => ({
        repoId: row.repo_id,
        owner: row.owner,
        name: row.name,
        latestScore: row.scores?.[0] ?? null,
        previousScore: row.scores?.[1] ?? null,
        latestTakenAt: row.latest_taken_at,
      }));
    },

    async distinctRepos() {
      const { rows } = await pool.query<WatchedRepo>(
        `SELECT DISTINCT r.id, r.owner, r.name FROM watchlist w JOIN repos r ON r.id = w.repo_id`,
      );
      return rows;
    },
  };
}
