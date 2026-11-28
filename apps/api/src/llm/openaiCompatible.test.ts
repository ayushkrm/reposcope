import { describe, expect, it, vi } from 'vitest';
import { LlmRefusalError } from './client';
import { LlmHttpError, OpenAICompatibleLLMClient } from './openaiCompatible';

const request = {
  system: 'sys',
  messages: [{ role: 'user' as const, content: 'hi' }],
  maxTokens: 100,
};

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

const reply = (content: string, finish_reason = 'stop') => ({
  choices: [{ message: { content }, finish_reason }],
});

function makeClient(provider: 'groq' | 'gemini', fetchFn: typeof fetch) {
  return new OpenAICompatibleLLMClient({
    provider,
    apiKey: 'test-key',
    model: 'test-model',
    fetch: fetchFn,
    sleep: async () => {},
  });
}

describe('OpenAICompatibleLLMClient', () => {
  it('posts a chat completion to the provider and returns the text and model', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => jsonResponse(reply('  {"ok":true}  ')));
    const result = await makeClient('groq', fetchFn).complete(request);

    expect(result).toEqual({ text: '{"ok":true}', model: 'test-model' });
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer test-key');
    const body = JSON.parse(init?.body as string);
    expect(body.model).toBe('test-model');
    expect(body.max_tokens).toBe(100);
    expect(body.messages).toEqual([
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'hi' },
    ]);
  });

  it('uses the Gemini OpenAI-compatible endpoint', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => jsonResponse(reply('{}')));
    await makeClient('gemini', fetchFn).complete(request);
    expect(fetchFn.mock.calls[0]?.[0]).toBe(
      'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    );
  });

  it('retries 429 and 5xx, then succeeds', async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({}, 429, { 'retry-after': '1' }))
      .mockResolvedValueOnce(jsonResponse({}, 503))
      .mockResolvedValueOnce(jsonResponse(reply('{}')));
    const result = await makeClient('groq', fetchFn).complete(request);
    expect(result.text).toBe('{}');
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('throws without retrying on a 401', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => jsonResponse({ error: 'bad key' }, 401));
    await expect(makeClient('groq', fetchFn).complete(request)).rejects.toBeInstanceOf(
      LlmHttpError,
    );
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('gives up after the retry budget on network errors', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => {
      throw new TypeError('fetch failed');
    });
    await expect(makeClient('groq', fetchFn).complete(request)).rejects.toThrow(
      /groq request failed/,
    );
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('turns a content filter stop into a refusal', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => jsonResponse(reply('', 'content_filter')));
    await expect(makeClient('gemini', fetchFn).complete(request)).rejects.toBeInstanceOf(
      LlmRefusalError,
    );
  });
});
