import { LlmAnalysisSchema, type LlmAnalysis, type SufficientFacts } from '@reposcope/shared';
import type { LLMClient, LlmMessage } from './client';
import { PROMPT_VERSION, SYSTEM_PROMPT, buildAnalyzeUserPrompt } from './prompts/analyze.v1';

// Generous: adaptive thinking also draws from this budget before the JSON is written.
const MAX_TOKENS = 16_000;

export type ScoreResult =
  | { ok: true; analysis: LlmAnalysis; model: string; promptVersion: string; attempts: number }
  | { ok: false; error: string; rawOutputs: string[]; model: string; promptVersion: string };

/** Pulls the JSON object out of a reply, tolerating stray code fences or a sentence around it. */
export function extractJson(text: string): unknown {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('No JSON object found in the reply');
  return JSON.parse(text.slice(start, end + 1));
}

type Validation = { ok: true; analysis: LlmAnalysis } | { ok: false; error: string };

export function validateAnalysis(text: string): Validation {
  let parsedJson: unknown;
  try {
    parsedJson = extractJson(text);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON' };
  }
  const result = LlmAnalysisSchema.safeParse(parsedJson);
  if (result.success) return { ok: true, analysis: result.data };
  const issues = result.error.issues
    .slice(0, 10)
    .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
    .join('; ');
  return { ok: false, error: issues };
}

/**
 * One call, and if the reply fails validation, exactly one retry that shows the model its
 * own reply and what was wrong. After that the caller marks the snapshot failed.
 */
export async function scoreFacts(llm: LLMClient, facts: SufficientFacts): Promise<ScoreResult> {
  const messages: LlmMessage[] = [{ role: 'user', content: buildAnalyzeUserPrompt(facts) }];
  const rawOutputs: string[] = [];
  let lastError = '';
  let model = llm.model;

  for (let attempt = 1; attempt <= 2; attempt++) {
    const completion = await llm.complete({
      system: SYSTEM_PROMPT,
      messages,
      maxTokens: MAX_TOKENS,
    });
    const text = completion.text;
    model = completion.model;
    rawOutputs.push(text);

    const validation = validateAnalysis(text);
    if (validation.ok) {
      return {
        ok: true,
        analysis: validation.analysis,
        model,
        promptVersion: PROMPT_VERSION,
        attempts: attempt,
      };
    }

    lastError = validation.error;
    messages.push(
      { role: 'assistant', content: text || '(empty reply)' },
      {
        role: 'user',
        content: `That reply was not valid: ${validation.error}. Reply again with only the corrected JSON object, following the exact schema.`,
      },
    );
  }

  return {
    ok: false,
    error: `LLM output invalid after 2 attempts: ${lastError}`,
    rawOutputs,
    model,
    promptVersion: PROMPT_VERSION,
  };
}
