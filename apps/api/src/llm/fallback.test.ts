import { describe, expect, it, vi } from 'vitest';
import type { LLMClient } from './client';
import { FallbackLLMClient } from './fallback';

const request = { system: 's', messages: [], maxTokens: 10 };

function fakeClient(model: string, impl: LLMClient['complete']): LLMClient {
  return { provider: model, model, complete: vi.fn(impl) };
}

describe('FallbackLLMClient', () => {
  it('uses the primary when it succeeds', async () => {
    const primary = fakeClient('groq-model', async () => ({ text: 'a', model: 'groq-model' }));
    const fallback = fakeClient('gemini-model', async () => ({ text: 'b', model: 'gemini-model' }));
    const client = new FallbackLLMClient(primary, fallback);

    expect(await client.complete(request)).toEqual({ text: 'a', model: 'groq-model' });
    expect(fallback.complete).not.toHaveBeenCalled();
  });

  it('falls back when the primary throws and reports the fallback model', async () => {
    const primary = fakeClient('groq-model', async () => {
      throw new Error('quota exceeded');
    });
    const fallback = fakeClient('gemini-model', async () => ({ text: 'b', model: 'gemini-model' }));
    const onFallback = vi.fn();
    const client = new FallbackLLMClient(primary, fallback, onFallback);

    expect(await client.complete(request)).toEqual({ text: 'b', model: 'gemini-model' });
    expect(onFallback).toHaveBeenCalledWith(expect.objectContaining({ message: 'quota exceeded' }));
  });

  it('throws the fallback error when both fail', async () => {
    const primary = fakeClient('p', async () => {
      throw new Error('primary down');
    });
    const fallback = fakeClient('f', async () => {
      throw new Error('fallback down');
    });
    await expect(new FallbackLLMClient(primary, fallback).complete(request)).rejects.toThrow(
      'fallback down',
    );
  });
});
