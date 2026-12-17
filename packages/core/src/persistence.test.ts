import { afterEach, describe, expect, it } from 'vitest';
import { createThemed } from './createThemed';
import { lightTheme } from './themes';
import { createTheme } from './types/theme';

const ai = {
  provider: {
    name: 'fixture',
    complete: async () => JSON.stringify({ colors: lightTheme.tokens.colors, custom: { v: 1 } }),
  },
};

describe('theme persistence', () => {
  afterEach(() => {
    localStorage.clear();
    document.getElementById('themed-js-styles')?.remove();
  });

  it('restores edited generated themes and removes them permanently on unregister', async () => {
    const first = createThemed({ ai });
    await first.init();
    const { id } = await first.generate('ocean breeze');
    first.updateThemeCustom(id, { v: 2 });
    await first.apply(id);

    const second = createThemed();
    await second.init();
    expect(second.getActive()?.id).toBe(id);
    expect(second.getActive()?.custom).toEqual({ v: 2 });
    expect(second.unregister(id)).toBe(true);
    expect(await second.getStorageManager()?.getActiveThemeId()).toBeNull();

    const third = createThemed();
    await third.init();
    expect(third.has(id)).toBe(false);
    expect(third.getActive()?.id).toBe('light');
  });

  it('persists inactive edits without switching themes or overwriting new app tokens', async () => {
    const first = createThemed();
    await first.init();
    first.updateThemeCustom('dark', { brand: 'local' });
    const dark = first.get('dark')!;
    const next = createThemed({ themes: [{ ...dark, tokens: lightTheme.tokens, custom: {} }] });
    await next.init();
    expect(next.get('dark')?.custom).toEqual({ brand: 'local' });
    expect(next.get('dark')?.tokens).toBe(lightTheme.tokens);
    expect(next.getActive()?.id).toBe('light');
  });

  it('restores applied imports and keeps the selection when removing another theme', async () => {
    const first = createThemed();
    const theme = createTheme({ id: 'brand', name: 'Brand', tokens: lightTheme.tokens });
    first.importTheme(JSON.stringify(theme));
    await first.apply(theme.id);
    first.unregister('dark');
    const next = createThemed();
    await next.init();
    expect(next.getActive()?.id).toBe(theme.id);
  });

  it('does not persist the theme or selection when generation opts out', async () => {
    const first = createThemed({ ai });
    await first.apply('dark');
    const theme = await first.generate('preview', { autoSave: false });
    expect(first.getActive()).toBe(theme);
    const next = createThemed();
    await next.init();
    expect(next.has(theme.id)).toBe(false);
    expect(next.getActive()?.id).toBe('dark');
  });

  it('respects disabled auto-save for generation, custom edits and removal', async () => {
    const first = createThemed({ ai });
    const theme = await first.generate('saved');
    first.configureStorage({ autoSave: false });
    first.updateThemeCustom(theme.id, { v: 2 });
    first.unregister(theme.id);
    await first.generate('preview');
    const next = createThemed();
    await next.init();
    expect(next.getActive()?.id).toBe(theme.id);
    expect(next.getActive()?.custom).toEqual({ v: 1 });
  });
});
