import type { Env } from './env';
import type { GithubOAuthClient } from './auth/github';
import { parseEncryptionKey } from './auth/crypto';
import type { JobStore } from './db/jobs';
import type { RepoStore } from './db/repos';
import type { SnapshotStore } from './db/snapshots';
import type { WatchlistStore } from './db/watchlist';
import type { CronConfig } from './routes/internal';
import type { AnalyzeQueue } from './queue/analyzeQueue';
import type { RateLimiter } from './queue/rateLimiter';
import type { UserStore } from './users/store';

export interface AppConfig {
  isProduction: boolean;
  webOrigin: string;
  jwtSecret: string;
  encryptionKey: Buffer;
  github: { clientId: string; callbackUrl: string };
}

// Everything the routes need is passed in, which keeps them testable without a DB or network.
export interface AppDeps {
  config: AppConfig;
  users: UserStore;
  github: GithubOAuthClient;
  repos: RepoStore;
  snapshots: SnapshotStore;
  jobs: JobStore;
  watchlist: WatchlistStore;
  queue: AnalyzeQueue;
  rateLimiter: RateLimiter;
  /** Enables POST /internal/refresh-watchlist when a CRON_SECRET is configured. */
  cron?: CronConfig;
}

export function configFromEnv(env: Env): AppConfig {
  return {
    isProduction: env.NODE_ENV === 'production',
    webOrigin: env.WEB_ORIGIN,
    jwtSecret: env.JWT_SECRET,
    encryptionKey: parseEncryptionKey(env.TOKEN_ENCRYPTION_KEY),
    github: { clientId: env.GITHUB_CLIENT_ID, callbackUrl: env.GITHUB_CALLBACK_URL },
  };
}
