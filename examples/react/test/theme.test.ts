import { ThemeProvider, useAITheme, useTheme } from '@themed.js/react';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';

it('syncs React consumers on edits and active theme removal', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div');
  const root = createRoot(host);
  let api!: ReturnType<typeof useTheme>;
  let ai!: ReturnType<typeof useAITheme>;
  function Consumer() {
    api = useTheme();
    ai = useAITheme();
    return `${api.theme?.id ?? 'none'}:${api.theme?.custom?.brand ?? '-'}`;
  }

  try {
    await act(async () => {
      root.render(createElement(ThemeProvider, null, createElement(Consumer)));
    });
    expect(host.textContent).toBe('light:-');
    await act(() => api.apply('dark'));
    act(() => api.updateThemeCustom('dark', { brand: 'Acme' }));
    expect(host.textContent).toBe('dark:Acme');
    expect(api.themes.find((t) => t.id === 'dark')?.custom?.brand).toBe('Acme');
    act(() => {
      api.unregister('light');
    });
    expect(host.textContent).toBe('dark:Acme');
    act(() => {
      api.unregister('dark');
    });
    expect(host.textContent).toBe('none:-');
    expect(api.themes.some((t) => t.id === 'dark')).toBe(false);
    expect(document.getElementById('themed-js-styles')).toBeNull();

    act(() =>
      ai.configureAI({
        provider: { name: 'fixture', complete: async () => '{"colors":{"background":"#111"}}' },
      })
    );
    expect(ai.modelInfo?.provider).toBe('fixture');
    await act(async () => {
      await ai.generate('night');
    });
    expect(api.theme?.name).toBe('night');
    expect(api.themes).toContain(api.theme);
  } finally {
    act(() => root.unmount());
    localStorage.clear();
    vi.unstubAllGlobals();
  }
});
