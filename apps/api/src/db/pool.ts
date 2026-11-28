import { Pool, types } from 'pg';

// pg returns BIGINT (int8) as a string to avoid precision loss. Our BIGINT columns hold
// GitHub ids, which are far below Number.MAX_SAFE_INTEGER, so plain numbers are safe and simpler.
types.setTypeParser(types.builtins.INT8, (value: string) => Number(value));

export function createPool(connectionString: string, max = 10): Pool {
  const pool = new Pool({ connectionString, max });
  // Without a listener, an error on an idle client (e.g. DB restart) crashes the process.
  pool.on('error', (err) => {
    console.error('[db] idle client error', err);
  });
  return pool;
}
