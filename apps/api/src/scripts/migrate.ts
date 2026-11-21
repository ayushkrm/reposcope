import 'dotenv/config';
import { createPool } from '../db/pool';
import { runMigrations } from '../db/migrations';
import { parseDbEnv } from '../env';

async function main(): Promise<void> {
  const env = parseDbEnv(process.env);
  const pool = createPool(env.DATABASE_URL);
  try {
    await runMigrations(pool);
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
