// Kept free of SDK imports so env parsing doesn't load provider clients.

export const LLM_PROVIDERS = ['anthropic', 'groq', 'gemini'] as const;
export type LlmProvider = (typeof LLM_PROVIDERS)[number];

/** Used when LLM_MODEL / LLM_FALLBACK_MODEL is not set. */
export const DEFAULT_MODELS: Record<LlmProvider, string> = {
  anthropic: 'claude-opus-5-5',
  groq: 'openai/gpt-oss-120b',
  gemini: 'gemini-3.5-flash',
};
