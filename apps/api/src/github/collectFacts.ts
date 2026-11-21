import type { Facts } from '@reposcope/shared';
import { buildFacts } from './facts';
import { fetchRepoData } from './fetcher';
import { GithubHttp, type EtagCache } from './http';

export interface CollectFactsInput {
  /** The analyzing user's GitHub token, so calls count against their own rate limit. */
  token: string;
  owner: string;
  name: string;
  nowMs?: number;
  fetchImpl?: typeof fetch;
  etagCache?: EtagCache;
  sleep?: (ms: number) => Promise<void>;
}

export type CollectFacts = (input: CollectFactsInput) => Promise<Facts>;

export const collectFacts: CollectFacts = async (input) => {
  const nowMs = input.nowMs ?? Date.now();
  const http = new GithubHttp({
    token: input.token,
    fetchImpl: input.fetchImpl,
    etagCache: input.etagCache,
    sleep: input.sleep,
  });
  const raw = await fetchRepoData(http, input.owner, input.name, { nowMs });
  return buildFacts(raw, nowMs);
};
