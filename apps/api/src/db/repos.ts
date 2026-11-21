import type { Pool } from 'pg';
import type { RepoSlug } from '@reposcope/shared';

export interface Repo {
  id: number;
  owner: string;
  name: string;
  githubId: number | null;
  language: string | null;
  lastSyncedAt: Date | null;
}

export interface RepoStore {
  /** Returns the existing row or creates one. Slugs must already be lowercase. */
  upsert(slug: RepoSlug): Promise<Repo>;
  findBySlug(slug: RepoSlug): Promise<Repo | null>;
  findById(id: number): Promise<Repo | null>;
  markSynced(id: number, update: { githubId: number; language: string | null }): Promise<void>;
}

interface RepoRow {
  id: number;
  owner: string;
  name: string;
  github_id: number | null;
  language: string | null;
  last_synced_at: Date | null;
}

const COLUMNS = 'id, owner, name, github_id, language, last_synced_at';

export function toRepo(row: RepoRow): Repo {
  return {
    id: row.id,
    owner: row.owner,
    name: row.name,
    githubId: row.github_id,
    language: row.language,
    lastSyncedAt: row.last_synced_at,
  };
}

export function createRepoStore(pool: Pool): RepoStore {
  return {
    async upsert(slug) {
      // DO UPDATE (a no-op) instead of DO NOTHING so RETURNING always yields the row.
      const { rows } = await pool.query<RepoRow>(
        `INSERT INTO repos (owner, name) VALUES ($1, $2)
         ON CONFLICT (owner, name) DO UPDATE SET owner = EXCLUDED.owner
         RETURNING ${COLUMNS}`,
        [slug.owner, slug.name],
      );
      const row = rows[0];
      if (!row) throw new Error('Repo upsert returned no row');
      return toRepo(row);
    },

    async findBySlug(slug) {
      const { rows } = await pool.query<RepoRow>(
        `SELECT ${COLUMNS} FROM repos WHERE owner = $1 AND name = $2`,
        [slug.owner, slug.name],
      );
      return rows[0] ? toRepo(rows[0]) : null;
    },

    async findById(id) {
      const { rows } = await pool.query<RepoRow>(`SELECT ${COLUMNS} FROM repos WHERE id = $1`, [
        id,
      ]);
      return rows[0] ? toRepo(rows[0]) : null;
    },

    async markSynced(id, { githubId, language }) {
      // If another row already owns this github_id (repo was renamed), keep the old link
      // rather than failing the whole analysis on the unique constraint.
      await pool.query(
        `UPDATE repos SET
           github_id = CASE
             WHEN EXISTS (SELECT 1 FROM repos WHERE github_id = $2 AND id <> $1) THEN github_id
             ELSE $2 END,
           language = $3,
           last_synced_at = now()
         WHERE id = $1`,
        [id, githubId, language],
      );
    },
  };
}
