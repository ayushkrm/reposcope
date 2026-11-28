import Anthropic from '@anthropic-ai/sdk';
import { LlmRefusalError, type LLMClient, type LlmCompletion, type LlmRequest } from './client';

export interface AnthropicClientOptions {
  apiKey: string;
  model: string;
}

/**
 * Claude via the official SDK.
 * - No temperature: current Claude models reject sampling params. Consistency comes from
 *   low effort, a tight JSON contract and zod validation instead.
 * - Server-side fallback: if a safety classifier declines, the API retries on a fallback model
 *   inside the same call rather than failing the analysis.
 */
export class AnthropicLLMClient implements LLMClient {
  readonly provider = 'anthropic';
  readonly model: string;
  private readonly client: Anthropic;

  constructor({ apiKey, model }: AnthropicClientOptions) {
    this.model = model;
    // The SDK already retries 429/5xx/connection errors (2 retries by default).
    this.client = new Anthropic({ apiKey });
  }

  async complete({ system, messages, maxTokens }: LlmRequest): Promise<LlmCompletion> {
    const response = await this.client.beta.messages.create({
      model: this.model,
      max_tokens: maxTokens,
      system,
      messages,
      // Scoring from a compact fact sheet doesn't need deep reasoning; low keeps it fast and cheap.
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    });

    if (response.stop_reason === 'refusal') {
      throw new LlmRefusalError('The model declined to analyze this repository');
    }

    const text = response.content
      .flatMap((block) => (block.type === 'text' ? [block.text] : []))
      .join('')
      .trim();
    return { text, model: this.model };
  }
}
