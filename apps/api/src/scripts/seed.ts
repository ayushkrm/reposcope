import 'dotenv/config';
import { createPool } from '../db/pool';
import { parseDbEnv } from '../env';

// A real public repo so later steps (fact collection, scoring) have something to work on.
// Upsert keeps the script safe to run repeatedly.
const DEMO_REPO = { owner: 'expressjs', name: 'express', language: 'JavaScript' } as const;

async function main(): Promise<void> {
  const env = parseDbEnv(process.env);
  const pool = createPool(env.DATABASE_URL);
  try {
    const { rows } = await pool.query<{ id: number }>(
      `INSERT INTO repos (owner, name, language)
       VALUES ($1, $2, $3)
       ON CONFLICT (owner, name) DO UPDATE SET language = EXCLUDED.language
       RETURNING id`,
      [DEMO_REPO.owner, DEMO_REPO.name, DEMO_REPO.language],
    );
    console.log(`[seed] repo ${DEMO_REPO.owner}/${DEMO_REPO.name} has id ${rows[0]?.id}`);
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
