import { AnthropicLLMClient } from './anthropic';
import type { LLMClient } from './client';
import { FallbackLLMClient } from './fallback';
import { OpenAICompatibleLLMClient } from './openaiCompatible';

import type { LlmProvider } from './providers';

export { DEFAULT_MODELS, LLM_PROVIDERS, type LlmProvider } from './providers';

export interface LlmConfig {
  provider: LlmProvider;
  model: string;
  apiKey: string;
}

/** Picks the provider from env. Add new providers here; callers only see LLMClient. */
export function createLLMClient(config: LlmConfig): LLMClient {
  switch (config.provider) {
    case 'anthropic':
      return new AnthropicLLMClient({ apiKey: config.apiKey, model: config.model });
    case 'groq':
    case 'gemini':
      return new OpenAICompatibleLLMClient({ ...config, provider: config.provider });
  }
}

/** The primary client, wrapped with a fallback provider when one is configured. */
export function createLLMClientWithFallback(
  primary: LlmConfig,
  fallback: LlmConfig | null,
  onFallback?: (err: unknown) => void,
): LLMClient {
  const client = createLLMClient(primary);
  return fallback ? new FallbackLLMClient(client, createLLMClient(fallback), onFallback) : client;
}
