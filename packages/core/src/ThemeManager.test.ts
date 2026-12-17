import { beforeEach, describe, expect, it } from 'vitest';
import { ThemeManager } from './ThemeManager';
import { darkTheme, lightTheme } from './themes';
import { createTheme } from './types/theme';

describe('ThemeManager', () => {
  let manager: ThemeManager;

  beforeEach(() => {
    manager = new ThemeManager({
      themes: [lightTheme, darkTheme],
      defaultTheme: 'light',
      storage: { type: 'none' },
    });
  });

  describe('register and getAll', () => {
    it('starts with registered themes', () => {
      const all = manager.getAll();
      expect(all).toHaveLength(2);
      expect(all.map((t) => t.id)).toContain('light');
      expect(all.map((t) => t.id)).toContain('dark');
    });

    it('register adds a theme', () => {
      const custom = createTheme({
        id: 'custom',
        name: 'Custom',
        tokens: lightTheme.tokens,
      });
      manager.register(custom);
      expect(manager.getAll()).toHaveLength(3);
      expect(manager.get('custom')).toEqual(
        expect.objectContaining({ id: 'custom', name: 'Custom' })
      );
    });
  });

  describe('apply and getActive', () => {
    it('apply sets active theme and injects CSS', async () => {
      await manager.apply('dark');
      expect(manager.getActive()?.id).toBe('dark');
      const style = document.getElementById('themed-js-styles');
      expect(style?.textContent).toContain(darkTheme.tokens.colors.background);
    });

    it('apply switches theme', async () => {
      await manager.apply('light');
      expect(manager.getActive()?.id).toBe('light');
      await manager.apply('dark');
      expect(manager.getActive()?.id).toBe('dark');
    });

    it('throws when applying unknown theme id', async () => {
      await expect(manager.apply('nonexistent')).rejects.toThrow('Theme not found');
    });

    it('does not switch state or CSS when a registered theme becomes invalid', async () => {
      await manager.apply('dark');
      const style = document.getElementById('themed-js-styles');
      const css = style?.textContent;
      const draft = structuredClone(lightTheme);
      manager.register(draft);
      Reflect.deleteProperty(draft.tokens.typography, 'fontSize');
      await expect(manager.apply('light')).rejects.toThrow('Invalid theme');
      expect(manager.getActive()).toBe(darkTheme);
      expect(style?.textContent).toBe(css);
    });
  });

  describe('get and has', () => {
    it('get returns theme by id', () => {
      expect(manager.get('light')).toEqual(lightTheme);
      expect(manager.get('dark')).toEqual(darkTheme);
      expect(manager.get('missing')).toBeUndefined();
    });

    it('has returns boolean', () => {
      expect(manager.has('light')).toBe(true);
      expect(manager.has('missing')).toBe(false);
    });
  });

  describe('unregister', () => {
    it('unregister removes theme', () => {
      expect(manager.has('dark')).toBe(true);
      const removed = manager.unregister('dark');
      expect(removed).toBe(true);
      expect(manager.has('dark')).toBe(false);
      expect(manager.getAll()).toHaveLength(1);
    });

    it('unregister returns false for unknown id', () => {
      expect(manager.unregister('missing')).toBe(false);
    });

    it('clears the active state and CSS before notifying listeners', async () => {
      await manager.apply('light');
      const snapshots: unknown[] = [];
      manager.on('theme:unregistered', () => {
        snapshots.push(manager.getActive(), document.getElementById('themed-js-styles'));
      });
      manager.unregister('light');
      expect(snapshots).toEqual([null, null]);
    });
  });

  describe('destroy', () => {
    it('clears state and DOM', async () => {
      await manager.apply('dark');
      expect(manager.getActive()).toBeTruthy();
      manager.destroy();
      expect(manager.getActive()).toBeNull();
      expect(manager.getAll()).toHaveLength(0);
      expect(document.getElementById('themed-js-styles')).toBeNull();
    });

    it('clears aiOrchestrator and storageManager after destroy', () => {
      manager.destroy();
      expect(manager.getAIOrchestrator()).toBeNull();
      expect(manager.getStorageManager()).toBeNull();
    });
  });

  describe('exportTheme / importTheme', () => {
    it('exportTheme serialises a theme to JSON', () => {
      const json = manager.exportTheme('light');
      const parsed = JSON.parse(json);
      expect(parsed.id).toBe('light');
      expect(parsed.tokens.colors.primary).toBe(lightTheme.tokens.colors.primary);
    });

    it('exportTheme throws for unknown id', () => {
      expect(() => manager.exportTheme('missing')).toThrow('Theme "missing" not found');
    });

    it('importTheme registers and returns a valid theme', () => {
      const json = manager.exportTheme('light');
      manager.unregister('light');
      expect(manager.has('light')).toBe(false);
      const imported = manager.importTheme(json);
      expect(imported.id).toBe('light');
      expect(manager.has('light')).toBe(true);
    });

    it('importTheme overwrites an existing theme', () => {
      const modified = { ...lightTheme, name: 'Light Modified' };
      const json = JSON.stringify(modified);
      manager.importTheme(json);
      expect(manager.get('light')?.name).toBe('Light Modified');
    });

    it('importTheme throws on invalid JSON', () => {
      expect(() => manager.importTheme('not json')).toThrow('importTheme: invalid JSON');
    });

    it('importTheme throws on invalid theme shape', () => {
      expect(() => manager.importTheme('{"id":"x"}')).toThrow(
        'importTheme: not a valid Theme object'
      );
    });

    it.each([
      { typography: {} },
      { colors: [] },
      { colors: { ...lightTheme.tokens.colors, primary: 1 } },
      { typography: { ...lightTheme.tokens.typography, fontWeight: { bold: '700' } } },
      { radius: { sm: '1px' } },
    ])('rejects incomplete or malformed token groups: %o', (invalid) => {
      const json = JSON.stringify({ ...lightTheme, tokens: { ...lightTheme.tokens, ...invalid } });
      expect(() => manager.importTheme(json)).toThrow('not a valid Theme');
      expect(manager.get('light')).toBe(lightTheme);
    });
  });

  describe('exportThemes / importThemes', () => {
    it('exportThemes with ids produces a bundle with those themes', () => {
      const json = manager.exportThemes(['light', 'dark']);
      const bundle = JSON.parse(json);
      expect(bundle.version).toBe('1');
      expect(bundle.themes).toHaveLength(2);
      expect(bundle.themes.map((t: { id: string }) => t.id)).toContain('light');
    });

    it('exportThemes with no args exports all registered themes', () => {
      const bundle = JSON.parse(manager.exportThemes());
      expect(bundle.themes).toHaveLength(manager.getAll().length);
    });

    it('exportThemes throws for unknown id', () => {
      expect(() => manager.exportThemes(['light', 'ghost'])).toThrow('Theme "ghost" not found');
    });

    it('importThemes from a bundle re-registers all themes', () => {
      const json = manager.exportThemes();
      manager.unregister('light');
      manager.unregister('dark');
      expect(manager.getAll()).toHaveLength(0);
      const imported = manager.importThemes(json);
      expect(imported).toHaveLength(2);
      expect(manager.has('light')).toBe(true);
      expect(manager.has('dark')).toBe(true);
    });

    it('importThemes accepts a plain array', () => {
      const json = JSON.stringify([lightTheme, darkTheme]);
      manager.unregister('light');
      manager.unregister('dark');
      manager.importThemes(json);
      expect(manager.has('light')).toBe(true);
      expect(manager.has('dark')).toBe(true);
    });

    it('importThemes throws on invalid JSON', () => {
      expect(() => manager.importThemes('bad')).toThrow('importThemes: invalid JSON');
    });

    it('importThemes throws on wrong shape', () => {
      expect(() => manager.importThemes('"a string"')).toThrow('importThemes: expected an array');
    });

    it('validates the entire batch before changing the registry or emitting events', () => {
      const registered: string[] = [];
      manager.on('theme:registered', ({ theme }) => registered.push(theme.id));
      const json = JSON.stringify([{ ...lightTheme, name: 'Changed' }, { id: 'bad' }]);
      expect(() => manager.importThemes(json)).toThrow('index 1 is not a valid Theme');
      expect(manager.get('light')).toBe(lightTheme);
      expect(registered).toEqual([]);
    });
  });

  describe('updateThemeCustom', () => {
    it('updates custom data on a registered theme', () => {
      const custom = { brand: 'Acme', tier: 'pro' };
      manager.updateThemeCustom('light', custom);
      expect(manager.get('light')?.custom).toEqual(custom);
    });

    it('updates activeTheme reference when the active theme is patched', async () => {
      await manager.apply('light');
      const custom = { tag: 'active-update' };
      manager.updateThemeCustom('light', custom);
      expect(manager.getActive()?.custom).toEqual(custom);
    });

    it('does not affect activeTheme when a different theme is patched', async () => {
      await manager.apply('light');
      manager.updateThemeCustom('dark', { tag: 'other' });
      expect(manager.getActive()?.id).toBe('light');
      expect(manager.getActive()?.custom).toBeUndefined();
    });

    it('throws when the theme id does not exist', () => {
      expect(() => manager.updateThemeCustom('nonexistent', {})).toThrow();
    });
  });
});
