import 'dotenv/config';
import { createRuntime } from './bootstrap';

// Long-running server (local dev, Render, Railway...). On Vercel, api/index.ts is the entry.
const runtime = createRuntime(process.env);

const server = runtime.app.listen(runtime.env.PORT, () => {
  console.log(`[api] listening on http://localhost:${runtime.env.PORT} (${runtime.mode} mode)`);
});

// Render/Railway send SIGTERM on deploy; finish in-flight requests and jobs, then close.
process.on('SIGTERM', () => {
  server.close(() => {
    runtime.close().finally(() => process.exit(0));
  });
});
