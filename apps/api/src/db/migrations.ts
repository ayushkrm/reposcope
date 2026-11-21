import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Pool } from 'pg';

// Works from both src/db (tsx) and dist/db (compiled), since both sit two levels below apps/api.
export const MIGRATIONS_DIR = join(__dirname, '..', '..', 'migrations');

// Arbitrary constant so concurrent deploys don't apply the same migration twice.
const MIGRATION_LOCK_ID = 727_001;

const MIGRATION_FILE_PATTERN = /^\d{3,}_[a-z0-9_]+\.sql$/;

/** Keeps .sql files, rejects badly named ones, and returns them in apply order. */
export function selectMigrationFiles(fileNames: string[]): string[] {
  const sqlFiles = fileNames.filter((name) => name.endsWith('.sql'));
  for (const name of sqlFiles) {
    if (!MIGRATION_FILE_PATTERN.test(name)) {
      throw new Error(`Invalid migration file name "${name}". Expected e.g. 003_add_thing.sql`);
    }
  }
  // Zero-padded numeric prefixes make plain string sort the correct order.
  return [...sqlFiles].sort();
}

export function pendingMigrations(allFiles: string[], applied: ReadonlySet<string>): string[] {
  return allFiles.filter((name) => !applied.has(name));
}

export async function runMigrations(
  pool: Pool,
  dir: string = MIGRATIONS_DIR,
  log: (message: string) => void = console.log,
): Promise<string[]> {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_ID]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name        TEXT PRIMARY KEY,
        applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    const { rows } = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
    const files = selectMigrationFiles(await readdir(dir));
    const pending = pendingMigrations(files, new Set(rows.map((row) => row.name)));

    for (const name of pending) {
      const sql = await readFile(join(dir, name), 'utf8');
      // One transaction per file: a failing migration leaves no half-applied schema behind.
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
        await client.query('COMMIT');
        log(`[migrate] applied ${name}`);
      } catch (err) {
        await client.query('ROLLBACK');
        const reason = err instanceof Error ? err.message : String(err);
        throw new Error(`Migration ${name} failed: ${reason}`, { cause: err });
      }
    }

    if (pending.length === 0) log('[migrate] database is up to date');
    return pending;
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_ID]).catch(() => undefined);
    client.release();
  }
}
