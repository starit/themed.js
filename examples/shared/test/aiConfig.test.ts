import { afterEach, describe, expect, it } from 'vitest';
import { AI_CONFIG_STORAGE_KEY, apiKeyError, readAIConfig } from '../aiConfig';

const sample = 'example_0123456789';

describe('demo API key format', () => {
  it.each([
    ['openai', 'sk-proj-'],
    ['openai', 'sk-'],
    ['claude', 'sk-ant-api03-'],
    ['gemini', 'AIza'],
    ['gemini', 'AQ.'],
    ['groq', 'gsk_'],
    ['moonshot', 'sk-'],
    ['deepseek', 'sk-'],
  ] as const)('accepts a %s key with prefix %s and surrounding whitespace', (provider, prefix) => {
    expect(apiKeyError(provider, ` ${prefix}${sample} `)).toBe('');
  });

  it.each(['', '   ', 'sk-short', `sk-${sample} text`, `"sk-${sample}"`, `Bearer sk-${sample}`])(
    'rejects invalid or wrapped input without echoing the key',
    (key) => {
      const error = apiKeyError('openai', key);
      expect(error).toBeTruthy();
      expect(error).not.toContain(sample);
    }
  );

  it('rechecks the selected provider and skips key validation for the extension', () => {
    expect(apiKeyError('groq', `sk-${sample}`)).toContain('gsk_');
    expect(apiKeyError('openai', `sk-ant-${sample}`)).toContain('Claude');
    expect(apiKeyError('extension', '')).toBe('');
    expect(apiKeyError('extension', 'partial draft')).toBe('');
  });
});

describe('remembered demo configuration', () => {
  afterEach(() => localStorage.removeItem(AI_CONFIG_STORAGE_KEY));

  it('ignores malformed, unsupported or invalid stored settings', () => {
    for (const value of [
      'bad JSON',
      JSON.stringify({ provider: 'unknown', apiKey: sample }),
      JSON.stringify({ provider: 'openai', apiKey: 42 }),
      JSON.stringify({ provider: 'groq', apiKey: `sk-${sample}` }),
    ]) {
      localStorage.setItem(AI_CONFIG_STORAGE_KEY, value);
      expect(readAIConfig()).toBeNull();
    }
  });

  it('normalizes legacy keys and never passes a key to the extension', () => {
    localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify({ apiKey: ` sk-${sample} ` }));
    expect(readAIConfig()).toEqual({ provider: 'openai', apiKey: `sk-${sample}` });
    localStorage.setItem(
      AI_CONFIG_STORAGE_KEY,
      JSON.stringify({ provider: 'extension', apiKey: sample })
    );
    expect(readAIConfig()).toEqual({ provider: 'extension' });
  });
});
