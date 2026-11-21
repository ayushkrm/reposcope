import type { Pool } from 'pg';
import type { Facts, LlmAnalysis, SnapshotStatus } from '@reposcope/shared';

export interface Snapshot {
  id: number;
  repoId: number;
  takenAt: Date;
  status: SnapshotStatus;
  /** Raw JSONB. Parse with the shared zod schemas before trusting it. */
  facts: unknown;
  llmOutput: unknown;
  overallScore: number | null;
  subScores: unknown;
  promptVersion: string | null;
  model: string | null;
}

export interface SaveAnalysisInput {
  analysis: LlmAnalysis;
  model: string;
  promptVersion: string;
}

export interface MarkFailedInput {
  model: string | null;
  promptVersion: string | null;
  /** Whatever the LLM returned, kept for debugging prompt issues. */
  llmOutput: unknown;
}

export interface SnapshotStore {
  create(repoId: number, facts: Facts, status: SnapshotStatus): Promise<number>;
  saveAnalysis(id: number, input: SaveAnalysisInput): Promise<void>;
  markFailed(id: number, input: MarkFailedInput): Promise<void>;
  findById(id: number): Promise<Snapshot | null>;
  /** Newest snapshot that finished (complete, insufficient_data or failed). */
  latestForRepo(repoId: number): Promise<Snapshot | null>;
  /** Completed snapshots, oldest first, for trend charts. */
  listCompleteForRepo(repoId: number, limit: number): Promise<Snapshot[]>;
}

interface SnapshotRow {
  id: number;
  repo_id: number;
  taken_at: Date;
  status: SnapshotStatus;
  facts: unknown;
  llm_output: unknown;
  overall_score: number | null;
  sub_scores: unknown;
  prompt_version: string | null;
  model: string | null;
}

const COLUMNS =
  'id, repo_id, taken_at, status, facts, llm_output, overall_score, sub_scores, prompt_version, model';

function toSnapshot(row: SnapshotRow): Snapshot {
  return {
    id: row.id,
    repoId: row.repo_id,
    takenAt: row.taken_at,
    status: row.status,
    facts: row.facts,
    llmOutput: row.llm_output,
    overallScore: row.overall_score,
    subScores: row.sub_scores,
    promptVersion: row.prompt_version,
    model: row.model,
  };
}

export function createSnapshotStore(pool: Pool): SnapshotStore {
  return {
    async create(repoId, facts, status) {
      // Stringify explicitly: pg would turn a top-level array into a Postgres array, not JSON.
      const { rows } = await pool.query<{ id: number }>(
        `INSERT INTO snapshots (repo_id, facts, status) VALUES ($1, $2::jsonb, $3) RETURNING id`,
        [repoId, JSON.stringify(facts), status],
      );
      const row = rows[0];
      if (!row) throw new Error('Snapshot insert returned no row');
      return row.id;
    },

    async saveAnalysis(id, { analysis, model, promptVersion }) {
      const subScores = {
        activity: analysis.activity,
        responsiveness: analysis.responsiveness,
        newcomerFriendliness: analysis.newcomerFriendliness,
      };
      await pool.query(
        `UPDATE snapshots SET
           status = 'complete', llm_output = $2::jsonb, overall_score = $3,
           sub_scores = $4::jsonb, model = $5, prompt_version = $6
         WHERE id = $1`,
        [
          id,
          JSON.stringify(analysis),
          analysis.overall,
          JSON.stringify(subScores),
          model,
          promptVersion,
        ],
      );
    },

    async markFailed(id, { model, promptVersion, llmOutput }) {
      await pool.query(
        `UPDATE snapshots SET status = 'failed', llm_output = $2::jsonb, model = $3, prompt_version = $4
         WHERE id = $1`,
        [id, JSON.stringify(llmOutput ?? null), model, promptVersion],
      );
    },

    async findById(id) {
      const { rows } = await pool.query<SnapshotRow>(
        `SELECT ${COLUMNS} FROM snapshots WHERE id = $1`,
        [id],
      );
      return rows[0] ? toSnapshot(rows[0]) : null;
    },

    async latestForRepo(repoId) {
      const { rows } = await pool.query<SnapshotRow>(
        `SELECT ${COLUMNS} FROM snapshots
         WHERE repo_id = $1 AND status IN ('complete', 'insufficient_data', 'failed')
         ORDER BY taken_at DESC LIMIT 1`,
        [repoId],
      );
      return rows[0] ? toSnapshot(rows[0]) : null;
    },

    async listCompleteForRepo(repoId, limit) {
      const { rows } = await pool.query<SnapshotRow>(
        `SELECT * FROM (
           SELECT ${COLUMNS} FROM snapshots
           WHERE repo_id = $1 AND status = 'complete'
           ORDER BY taken_at DESC LIMIT $2
         ) recent ORDER BY taken_at ASC`,
        [repoId, limit],
      );
      return rows.map(toSnapshot);
    },
  };
}
