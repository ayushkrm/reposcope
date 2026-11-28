import type { LLMClient, LlmCompletion, LlmRequest } from './client';

/**
 * Tries the primary provider and, if it throws (outage, quota, refusal), the fallback.
 * Each provider has already done its own retries by the time it throws.
 */
export class FallbackLLMClient implements LLMClient {
  readonly provider: string;
  readonly model: string;

  constructor(
    private readonly primary: LLMClient,
    private readonly fallback: LLMClient,
    private readonly onFallback: (err: unknown) => void = () => {},
  ) {
    this.provider = primary.provider;
    this.model = primary.model;
  }

  async complete(request: LlmRequest): Promise<LlmCompletion> {
    try {
      return await this.primary.complete(request);
    } catch (err) {
      this.onFallback(err);
      return this.fallback.complete(request);
    }
  }
}
