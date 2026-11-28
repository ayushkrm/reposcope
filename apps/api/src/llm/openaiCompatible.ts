import { LlmRefusalError, type LLMClient, type LlmCompletion, type LlmRequest } from './client';

// Groq and Gemini both expose an OpenAI-style /chat/completions endpoint, so one small
// fetch-based client covers both without pulling in another SDK.

export const OPENAI_COMPATIBLE_BASE_URLS = {
  groq: 'https://api.groq.com/openai/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai',
} as const;

export type OpenAICompatibleProvider = keyof typeof OPENAI_COMPATIBLE_BASE_URLS;

export interface OpenAICompatibleClientOptions {
  provider: OpenAICompatibleProvider;
  apiKey: string;
  model: string;
  /** Retries for 429/5xx/network errors, on top of the first try. */
  maxRetries?: number;
  timeoutMs?: number;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

interface ChatCompletionResponse {
  choices?: { message?: { content?: string | null }; finish_reason?: string | null }[];
}

const RETRYABLE_STATUS = new Set([408, 409, 429, 500, 502, 503, 504]);
const MAX_RETRY_DELAY_MS = 30_000;

export class LlmHttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export class OpenAICompatibleLLMClient implements LLMClient {
  readonly provider: OpenAICompatibleProvider;
  readonly model: string;
  private readonly apiKey: string;
  private readonly maxRetries: number;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(options: OpenAICompatibleClientOptions) {
    this.provider = options.provider;
    this.model = options.model;
    this.apiKey = options.apiKey;
    this.maxRetries = options.maxRetries ?? 2;
    this.timeoutMs = options.timeoutMs ?? 120_000;
    this.fetchFn = options.fetch ?? fetch;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  async complete({ system, messages, maxTokens }: LlmRequest): Promise<LlmCompletion> {
    const body = JSON.stringify({
      model: this.model,
      messages: [{ role: 'system', content: system }, ...messages],
      max_tokens: maxTokens,
      // Scores should be repeatable; the prompt asks for JSON and zod validates it anyway.
      temperature: 0.2,
      response_format: { type: 'json_object' },
    });

    for (let attempt = 0; ; attempt++) {
      let response: Response;
      try {
        response = await this.fetchFn(
          `${OPENAI_COMPATIBLE_BASE_URLS[this.provider]}/chat/completions`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.apiKey}` },
            body,
            signal: AbortSignal.timeout(this.timeoutMs),
          },
        );
      } catch (err) {
        if (attempt < this.maxRetries) {
          await this.sleep(backoffMs(attempt));
          continue;
        }
        throw new Error(`${this.provider} request failed: ${errorMessage(err)}`);
      }

      if (!response.ok) {
        if (RETRYABLE_STATUS.has(response.status) && attempt < this.maxRetries) {
          await this.sleep(retryAfterMs(response) ?? backoffMs(attempt));
          continue;
        }
        // Never echo the request (it carries the key); the error body is safe to surface.
        const detail = (await response.text().catch(() => '')).slice(0, 300);
        throw new LlmHttpError(
          response.status,
          `${this.provider} returned HTTP ${response.status}${detail ? `: ${detail}` : ''}`,
        );
      }

      const json = (await response.json()) as ChatCompletionResponse;
      const choice = json.choices?.[0];
      if (choice?.finish_reason === 'content_filter') {
        throw new LlmRefusalError('The model declined to analyze this repository');
      }
      return { text: (choice?.message?.content ?? '').trim(), model: this.model };
    }
  }
}

function backoffMs(attempt: number): number {
  return Math.min(1000 * 2 ** attempt, MAX_RETRY_DELAY_MS);
}

function retryAfterMs(response: Response): number | null {
  const seconds = Number(response.headers.get('retry-after'));
  return Number.isFinite(seconds) && seconds > 0
    ? Math.min(seconds * 1000, MAX_RETRY_DELAY_MS)
    : null;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
