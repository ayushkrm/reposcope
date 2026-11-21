import { AnthropicLLMClient } from './anthropic';
import type { LLMClient } from './client';

export interface LlmConfig {
  provider: 'anthropic';
  model: string;
  apiKey: string;
}

/** Picks the provider from env. Add new providers here; callers only see LLMClient. */
export function createLLMClient(config: LlmConfig): LLMClient {
  switch (config.provider) {
    case 'anthropic':
      return new AnthropicLLMClient({ apiKey: config.apiKey, model: config.model });
  }
}
