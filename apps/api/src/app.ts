import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type ErrorRequestHandler, type Express } from 'express';
import type { HealthResponse } from '@reposcope/shared';
import { createAuthRouter } from './auth/routes';
import type { AppDeps } from './deps';
import { createInternalRouter } from './routes/internal';
import { createRepoRouter } from './routes/repos';
import { createWatchlistRouter } from './routes/watchlist';

// Building the app separately from listen() lets tests hit routes without opening a port.
export function createApp(deps: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  // Render/Railway terminate TLS at a proxy; trust it so req.ip/req.secure are correct.
  if (deps.config.isProduction) app.set('trust proxy', 1);

  // Only our web app may call the API from a browser, and it must send cookies (credentials).
  app.use(cors({ origin: deps.config.webOrigin, credentials: true }));
  app.use(cookieParser());
  app.use(express.json({ limit: '10kb' }));

  app.get('/health', (_req, res) => {
    const body: HealthResponse = {
      status: 'ok',
      service: 'api',
      uptimeSeconds: Math.round(process.uptime()),
    };
    res.json(body);
  });

  app.use(createAuthRouter(deps));
  app.use(createRepoRouter(deps));
  app.use(createWatchlistRouter(deps));
  if (deps.cron) app.use(createInternalRouter(deps.cron));

  app.use((_req, res) => {
    res.status(404).json({ error: 'not_found' });
  });

  // Express 5 forwards rejected async handlers here. Log the detail, return a generic message.
  const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
    // express.json() throws a 400-type error for malformed bodies; don't report those as 500s.
    if (
      typeof err === 'object' &&
      err !== null &&
      'type' in err &&
      err.type === 'entity.parse.failed'
    ) {
      res.status(400).json({ error: 'invalid_json' });
      return;
    }
    console.error('[api] unhandled error', err);
    res.status(500).json({ error: 'internal_error', message: 'Something went wrong' });
  };
  app.use(errorHandler);

  return app;
}
