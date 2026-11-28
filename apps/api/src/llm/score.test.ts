import { describe, expect, it, vi } from 'vitest';
import { sufficientFacts, validAnalysis } from '../test/factsFixture';
import type { LLMClient } from './client';
import { PROMPT_VERSION, buildAnalyzeUserPrompt } from './prompts/analyze.v1';
import { extractJson, scoreFacts } from './score';

function mockLlm(replies: string[]) {
  const complete = vi.fn<LLMClient['complete']>();
  for (const reply of replies) complete.mockResolvedValueOnce({ text: reply, model: 'mock-model' });
  const llm: LLMClient = { provider: 'mock', model: 'mock-model', complete };
  return { llm, complete };
}

describe('scoreFacts', () => {
  it('returns the analysis when the first reply is valid', async () => {
    const { llm, complete } = mockLlm([JSON.stringify(validAnalysis)]);
    const result = await scoreFacts(llm, sufficientFacts);

    expect(result).toMatchObject({
      ok: true,
      attempts: 1,
      model: 'mock-model',
      promptVersion: PROMPT_VERSION,
    });
    if (result.ok) expect(result.analysis.overall).toBe(74);
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('records the model that actually answered (e.g. after a provider fallback)', async () => {
    const complete = vi.fn<LLMClient['complete']>(async () => ({
      text: JSON.stringify(validAnalysis),
      model: 'gemini-3.5-flash',
    }));
    const llm: LLMClient = { provider: 'groq', model: 'openai/gpt-oss-120b', complete };
    const result = await scoreFacts(llm, sufficientFacts);
    expect(result.model).toBe('gemini-3.5-flash');
  });

  it('retries once with feedback when the first reply is invalid', async () => {
    const { llm, complete } = mockLlm([
      'Sure! Here is my take: great repo.',
      JSON.stringify(validAnalysis),
    ]);
    const result = await scoreFacts(llm, sufficientFacts);

    expect(result).toMatchObject({ ok: true, attempts: 2 });
    const retry = complete.mock.calls[1]?.[0];
    expect(retry?.messages).toHaveLength(3);
    expect(retry?.messages[1]?.role).toBe('assistant');
    expect(retry?.messages[2]?.content).toMatch(/not valid/);
  });

  it('fails after two invalid replies and keeps both outputs', async () => {
    const badScore = JSON.stringify({ ...validAnalysis, overall: 150 });
    const { llm, complete } = mockLlm(['not json', badScore]);
    const result = await scoreFacts(llm, sufficientFacts);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.rawOutputs).toEqual(['not json', badScore]);
      expect(result.error).toMatch(/overall/);
    }
    expect(complete).toHaveBeenCalledTimes(2);
  });

  it('rejects claims that cite metrics not in the facts vocabulary', async () => {
    const invented = {
      ...validAnalysis,
      strengths: [{ text: 'Great vibes', metrics: ['vibes'] }],
      citedMetrics: ['vibes'],
    };
    const { llm } = mockLlm([JSON.stringify(invented), JSON.stringify(invented)]);
    expect((await scoreFacts(llm, sufficientFacts)).ok).toBe(false);
  });
});

describe('extractJson', () => {
  it('strips code fences and surrounding text', () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(() => extractJson('no braces here')).toThrow();
  });
});

describe('buildAnalyzeUserPrompt', () => {
  it('fences untrusted samples after the fact sheet', () => {
    const prompt = buildAnalyzeUserPrompt(sufficientFacts);
    expect(prompt.indexOf('Fact sheet')).toBeLessThan(prompt.indexOf('<untrusted_samples>'));
    expect(prompt).toContain('"medianFirstResponseHours": 5');
  });
});
