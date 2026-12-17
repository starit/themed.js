import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeManager } from '../ThemeManager';
import { defaultAIModels } from '../types/options';
import { createAIProvider } from './createAIProvider';

const providers = Object.keys(defaultAIModels) as (keyof typeof defaultAIModels)[];

describe('built-in AI models', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(providers)('%s sends the displayed default in both request modes', async (provider) => {
    const ai = { provider, maxRetries: 0 };
    const manager = new ThemeManager({ ai });
    const model = defaultAIModels[provider];
    expect(manager.getAIConfig()).toEqual({ provider, model });

    const response =
      provider === 'claude'
        ? { content: [{ type: 'thinking' }, { type: 'text', text: 'ok' }] }
        : { choices: [{ message: { content: 'ok' } }] };
    const delta =
      provider === 'claude'
        ? { type: 'content_block_delta', delta: { text: 'ok' } }
        : { choices: [{ delta: { content: 'ok' } }] };
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(response)))
      .mockResolvedValueOnce(new Response(`data: ${JSON.stringify(delta)}\n\n`))
      .mockResolvedValueOnce(new Response(JSON.stringify(response)));

    const client = createAIProvider(ai);
    await expect(client.complete([])).resolves.toBe('ok');
    const chunks = [];
    for await (const chunk of client.stream!([])) chunks.push(chunk);
    expect(chunks).toEqual(['ok']);

    const override = { ...ai, model: 'explicit-model' };
    manager.configureAI(override);
    expect(manager.getAIConfig()?.model).toBe(override.model);
    await createAIProvider(override).complete([]);

    const [normal, stream, explicit] = fetch.mock.calls.map(([, init]) =>
      JSON.parse(String(init?.body))
    );
    expect(normal.model).toBe(model);
    expect(stream).toEqual({ ...normal, stream: true });
    expect(explicit.model).toBe(override.model);
    if (provider === 'openai') {
      expect(normal).toMatchObject({ max_completion_tokens: 2000, reasoning_effort: 'none' });
      expect(normal).not.toHaveProperty('max_tokens');
      expect(normal).not.toHaveProperty('temperature');
    }
    if (provider === 'gemini' || provider === 'moonshot') {
      expect(normal.reasoning_effort).toBe('low');
    }
    if (provider === 'deepseek') expect(normal.thinking).toEqual({ type: 'disabled' });
  });

  it('does not infer a model for extensions or third-party providers with a built-in name', () => {
    const manager = new ThemeManager({ ai: { provider: 'extension' } });
    expect(manager.getAIConfig()?.model).toBeUndefined();
    manager.configureAI({ provider: { name: 'openai', complete: async () => 'ok' } });
    expect(manager.getAIConfig()?.model).toBeUndefined();
  });
});
