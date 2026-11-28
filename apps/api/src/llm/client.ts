// Provider-neutral interface so the scoring logic never imports a vendor SDK directly.

export interface LlmMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface LlmRequest {
  system: string;
  messages: LlmMessage[];
  maxTokens: number;
}

export interface LlmCompletion {
  text: string;
  /** The model that actually produced this reply (differs from `model` after a fallback). */
  model: string;
}

export interface LLMClient {
  readonly provider: string;
  readonly model: string;
  /** Returns the model's text reply. Throws on transport errors and refusals. */
  complete(request: LlmRequest): Promise<LlmCompletion>;
}

export class LlmRefusalError extends Error {}
