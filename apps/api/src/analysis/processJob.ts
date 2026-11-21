import { decryptSecret } from '../auth/crypto';
import type { JobStore } from '../db/jobs';
import type { RepoStore } from '../db/repos';
import type { SnapshotStore } from '../db/snapshots';
import type { CollectFacts } from '../github/collectFacts';
import type { LLMClient } from '../llm/client';
import { scoreFacts } from '../llm/score';
import type { AnalyzeJobData } from '../queue/analyzeQueue';
import type { UserStore } from '../users/store';

export interface ProcessDeps {
  repos: RepoStore;
  snapshots: SnapshotStore;
  jobs: JobStore;
  users: UserStore;
  llm: LLMClient;
  collectFacts: CollectFacts;
  encryptionKey: Buffer;
  /** Server token for jobs with no user (cron, demo seed). */
  fallbackGithubToken: string | null;
}

export class MissingGithubTokenError extends Error {}

async function resolveToken(deps: ProcessDeps, userId: number | null): Promise<string> {
  if (userId !== null) {
    const encrypted = await deps.users.getEncryptedToken(userId);
    if (encrypted) return decryptSecret(encrypted, deps.encryptionKey);
  }
  if (deps.fallbackGithubToken) return deps.fallbackGithubToken;
  throw new MissingGithubTokenError('No GitHub token available for this job');
}

export type ProcessOutcome =
  { status: 'done'; snapshotId: number } | { status: 'failed'; snapshotId: number; error: string };

/**
 * facts -> snapshot(facts_ready) -> LLM -> snapshot(complete).
 * GitHub/network errors throw, so BullMQ retries with backoff. An invalid LLM reply does not
 * throw: it was already retried once, so the snapshot and job are marked failed for good.
 */
export async function processAnalyzeJob(
  deps: ProcessDeps,
  data: AnalyzeJobData,
): Promise<ProcessOutcome> {
  await deps.jobs.markActive(data.jobId);

  const token = await resolveToken(deps, data.userId);
  const facts = await deps.collectFacts({ token, owner: data.owner, name: data.name });
  await deps.repos.markSynced(data.repoId, {
    githubId: facts.repo.githubId,
    language: facts.repo.language,
  });

  if (facts.status === 'insufficient_data') {
    // Scoring a near-empty repo would just produce confident nonsense, so skip the LLM.
    const snapshotId = await deps.snapshots.create(data.repoId, facts, 'insufficient_data');
    await deps.jobs.markDone(data.jobId, snapshotId);
    return { status: 'done', snapshotId };
  }

  const snapshotId = await deps.snapshots.create(data.repoId, facts, 'facts_ready');
  const result = await scoreFacts(deps.llm, facts);

  if (result.ok) {
    await deps.snapshots.saveAnalysis(snapshotId, {
      analysis: result.analysis,
      model: result.model,
      promptVersion: result.promptVersion,
    });
    await deps.jobs.markDone(data.jobId, snapshotId);
    return { status: 'done', snapshotId };
  }

  await deps.snapshots.markFailed(snapshotId, {
    model: result.model,
    promptVersion: result.promptVersion,
    llmOutput: { error: result.error, rawOutputs: result.rawOutputs },
  });
  await deps.jobs.markFailed(data.jobId, result.error, snapshotId);
  return { status: 'failed', snapshotId, error: result.error };
}
