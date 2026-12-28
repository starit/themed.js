export const AI_CONFIG_STORAGE_KEY = 'themed-demo-ai-config';

const prefixes = {
  openai: ['sk-'],
  claude: ['sk-ant-'],
  gemini: ['AIza', 'AQ.'],
  groq: ['gsk_'],
  moonshot: ['sk-'],
  deepseek: ['sk-'],
};

export type DemoProvider = keyof typeof prefixes | 'extension';

// Catch paste mistakes locally. The provider still decides whether the key works.
export function apiKeyError(provider: DemoProvider, value: string): string {
  if (provider === 'extension') return '';
  const key = value.trim();
  if (!key) return 'Enter an API key.';
  if (!/^[A-Za-z0-9._~+/-]+=*$/.test(key)) {
    return 'Paste only the API key, without spaces, quotes or a Bearer prefix.';
  }
  if (key.length < 16) return 'This key looks too short. Paste the complete API key.';
  if (provider !== 'claude' && key.startsWith('sk-ant-')) {
    return 'This looks like a Claude key. Check the selected provider.';
  }
  const expected = prefixes[provider];
  if (!expected.some((prefix) => key.startsWith(prefix))) {
    return `Check the selected provider. Expected a key starting with ${expected.join(' or ')}.`;
  }
  return '';
}

export function readAIConfig() {
  try {
    const saved = localStorage.getItem(AI_CONFIG_STORAGE_KEY);
    if (!saved) return null;
    const { provider = 'openai', apiKey } = JSON.parse(saved);
    if (provider === 'extension') return { provider: 'extension' as const };
    if (typeof provider !== 'string' || !Object.hasOwn(prefixes, provider)) return null;
    const name = provider as keyof typeof prefixes;
    if (typeof apiKey !== 'string' || apiKeyError(name, apiKey)) return null;
    return { provider: name, apiKey: apiKey.trim() };
  } catch {
    return null;
  }
}
