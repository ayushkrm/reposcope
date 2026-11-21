import type { Pool } from 'pg';

export interface User {
  id: number;
  githubId: number;
  username: string;
  avatarUrl: string | null;
  createdAt: Date;
}

export interface UpsertGithubUserInput {
  githubId: number;
  username: string;
  avatarUrl: string | null;
  /** Already encrypted with encryptSecret; this layer never sees the plaintext token. */
  encryptedToken: string;
}

// Routes depend on this interface, not on pg, so tests can use an in-memory fake.
export interface UserStore {
  upsertGithubUser(input: UpsertGithubUserInput): Promise<User>;
  findById(id: number): Promise<User | null>;
  /** Encrypted GitHub token for background jobs; decrypt only right before use. */
  getEncryptedToken(id: number): Promise<string | null>;
}

interface UserRow {
  id: number;
  github_id: number;
  username: string;
  avatar_url: string | null;
  created_at: Date;
}

const USER_COLUMNS = 'id, github_id, username, avatar_url, created_at';

function toUser(row: UserRow): User {
  return {
    id: row.id,
    githubId: row.github_id,
    username: row.username,
    avatarUrl: row.avatar_url,
    createdAt: row.created_at,
  };
}

export function createUserStore(pool: Pool): UserStore {
  return {
    async upsertGithubUser(input) {
      // Keyed on github_id (stable) rather than username, which users can rename.
      const { rows } = await pool.query<UserRow>(
        `INSERT INTO users (github_id, username, avatar_url, github_token_encrypted)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (github_id) DO UPDATE SET
           username = EXCLUDED.username,
           avatar_url = EXCLUDED.avatar_url,
           github_token_encrypted = EXCLUDED.github_token_encrypted,
           updated_at = now()
         RETURNING ${USER_COLUMNS}`,
        [input.githubId, input.username, input.avatarUrl, input.encryptedToken],
      );
      const row = rows[0];
      if (!row) throw new Error('User upsert returned no row');
      return toUser(row);
    },

    async findById(id) {
      const { rows } = await pool.query<UserRow>(
        `SELECT ${USER_COLUMNS} FROM users WHERE id = $1`,
        [id],
      );
      const row = rows[0];
      return row ? toUser(row) : null;
    },

    async getEncryptedToken(id) {
      const { rows } = await pool.query<{ github_token_encrypted: string | null }>(
        'SELECT github_token_encrypted FROM users WHERE id = $1',
        [id],
      );
      return rows[0]?.github_token_encrypted ?? null;
    },
  };
}
