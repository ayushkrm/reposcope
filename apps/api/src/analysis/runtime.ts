import { parseEncryptionKey } from '../auth/crypto';
import type { WorkerEnv } from '../env';
import { collectFacts } from '../github/collectFacts';
import { createLLMClientWithFallback } from '../llm';
import type { AnalyzeJobData } from '../queue/analyzeQueue';
import { processAnalyzeJob, type ProcessDeps } from './processJob';

// Shared by the standalone worker (Redis/BullMQ) and the API's in-process mode (no Redis).

type Stores = Pick<ProcessDeps, 'repos' | 'snapshots' | 'jobs' | 'users'>;

export function createProcessDeps(env: WorkerEnv, stores: Stores): ProcessDeps {
  return {
    ...stores,
    llm: createLLMClientWithFallback(
      { provider: env.LLM_PROVIDER, model: env.LLM_MODEL, apiKey: env.LLM_API_KEY },
      env.LLM_FALLBACK_PROVIDER && env.LLM_FALLBACK_MODEL && env.LLM_FALLBACK_API_KEY
        ? {
            provider: env.LLM_FALLBACK_PROVIDER,
            model: env.LLM_FALLBACK_MODEL,
            apiKey: env.LLM_FALLBACK_API_KEY,
          }
        : null,
      (err) =>
        console.warn(
          `[llm] ${env.LLM_PROVIDER} failed, falling back to ${env.LLM_FALLBACK_PROVIDER}:`,
          err instanceof Error ? err.message : err,
        ),
    ),
    collectFacts,
    encryptionKey: parseEncryptionKey(env.TOKEN_ENCRYPTION_KEY),
    fallbackGithubToken: env.GITHUB_FALLBACK_TOKEN ?? null,
  };
}

export async function runAnalyzeJob(deps: ProcessDeps, data: AnalyzeJobData) {
  const outcome = await processAnalyzeJob(deps, data);
  console.log(`[analyze] job ${data.jobId} ${data.owner}/${data.name}: ${outcome.status}`);
  return outcome;
}

export function describeLlm(env: WorkerEnv): string {
  const fallback = env.LLM_FALLBACK_PROVIDER
    ? `, fallback ${env.LLM_FALLBACK_PROVIDER}/${env.LLM_FALLBACK_MODEL}`
    : '';
  return `${env.LLM_PROVIDER}/${env.LLM_MODEL}${fallback}`;
}
