import { randomBytes } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { encryptSecret } from '../auth/crypto';
import type { CollectFacts } from '../github/collectFacts';
import type { LLMClient } from '../llm/client';
import { InMemoryUserStore, fakeStores } from '../test/fakes';
import { insufficientFacts, sufficientFacts, validAnalysis } from '../test/factsFixture';
import { processAnalyzeJob, type ProcessDeps } from './processJob';

const data = { jobId: 5, repoId: 1, owner: 'acme', name: 'widget', userId: 1 };

async function setup(
  options: { facts?: typeof sufficientFacts | typeof insufficientFacts; replies?: string[] } = {},
) {
  const stores = fakeStores();
  const users = new InMemoryUserStore();
  const key = randomBytes(32);
  await users.upsertGithubUser({
    githubId: 1,
    username: 'octocat',
    avatarUrl: null,
    encryptedToken: encryptSecret('gho_user', key),
  });
  const collectFacts = vi.fn<CollectFacts>(async () => options.facts ?? sufficientFacts);
  const complete = vi.fn<LLMClient['complete']>();
  for (const reply of options.replies ?? [JSON.stringify(validAnalysis)])
    complete.mockResolvedValueOnce({ text: reply, model: 'mock-model' });

  const deps: ProcessDeps = {
    ...stores,
    users,
    llm: { provider: 'mock', model: 'mock-model', complete },
    collectFacts,
    encryptionKey: key,
    fallbackGithubToken: 'gho_server',
  };
  return { deps, stores, collectFacts, complete };
}

describe('processAnalyzeJob', () => {
  it('collects facts with the user token, scores them and marks the job done', async () => {
    const { deps, stores, collectFacts } = await setup();
    const outcome = await processAnalyzeJob(deps, data);

    expect(outcome).toEqual({ status: 'done', snapshotId: 10 });
    expect(stores.jobs.markActive).toHaveBeenCalledWith(5);
    expect(collectFacts.mock.calls[0]?.[0].token).toBe('gho_user');
    expect(stores.snapshots.create).toHaveBeenCalledWith(1, sufficientFacts, 'facts_ready');
    expect(stores.snapshots.saveAnalysis).toHaveBeenCalledWith(10, {
      analysis: validAnalysis,
      model: 'mock-model',
      promptVersion: 'analyze.v1',
    });
    expect(stores.jobs.markDone).toHaveBeenCalledWith(5, 10);
    expect(stores.repos.markSynced).toHaveBeenCalledWith(1, {
      githubId: 42,
      language: 'TypeScript',
    });
  });

  it('skips the LLM for insufficient data', async () => {
    const { deps, stores, complete } = await setup({ facts: insufficientFacts });
    await processAnalyzeJob(deps, data);

    expect(complete).not.toHaveBeenCalled();
    expect(stores.snapshots.create).toHaveBeenCalledWith(1, insufficientFacts, 'insufficient_data');
    expect(stores.jobs.markDone).toHaveBeenCalledWith(5, 10);
  });

  it('marks snapshot and job failed after two invalid LLM replies', async () => {
    const { deps, stores } = await setup({ replies: ['nope', 'still nope'] });
    const outcome = await processAnalyzeJob(deps, data);

    expect(outcome.status).toBe('failed');
    expect(stores.snapshots.markFailed).toHaveBeenCalled();
    expect(stores.jobs.markFailed).toHaveBeenCalledWith(5, expect.stringMatching(/invalid/), 10);
    expect(stores.snapshots.saveAnalysis).not.toHaveBeenCalled();
  });

  it('uses the fallback token for system jobs', async () => {
    const { deps, collectFacts } = await setup();
    await processAnalyzeJob(deps, { ...data, userId: null });
    expect(collectFacts.mock.calls[0]?.[0].token).toBe('gho_server');
  });

  it('lets GitHub errors propagate so BullMQ retries', async () => {
    const { deps, collectFacts, stores } = await setup();
    collectFacts.mockRejectedValueOnce(new Error('GitHub 502'));
    await expect(processAnalyzeJob(deps, data)).rejects.toThrow('GitHub 502');
    expect(stores.jobs.markDone).not.toHaveBeenCalled();
  });
});
