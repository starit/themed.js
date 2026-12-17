import { themedPlugin, useTheme } from '@themed.js/vue';
import { expect, it, vi } from 'vitest';
import { createApp, nextTick } from 'vue';

it('syncs Vue consumers on edits and active theme removal', async () => {
  const host = document.createElement('div');
  let api!: ReturnType<typeof useTheme>;
  const app = createApp({
    setup() {
      api = useTheme();
      return () => `${api.theme.value?.id ?? 'none'}:${api.theme.value?.custom?.brand ?? '-'}`;
    },
  });
  app.use(themedPlugin, { storage: { type: 'none' } });
  app.mount(host);
  try {
    await vi.waitFor(() => expect(api.initialized.value).toBe(true));
    expect(host.textContent).toBe('light:-');
    await api.apply('dark');
    api.updateThemeCustom('dark', { brand: 'Acme' });
    await nextTick();
    expect(host.textContent).toBe('dark:Acme');
    expect(api.themes.value.find((t) => t.id === 'dark')?.custom?.brand).toBe('Acme');
    api.unregister('light');
    await nextTick();
    expect(host.textContent).toBe('dark:Acme');
    api.unregister('dark');
    await nextTick();
    expect(host.textContent).toBe('none:-');
    expect(api.themes.value.some((t) => t.id === 'dark')).toBe(false);
    expect(document.getElementById('themed-js-styles')).toBeNull();
  } finally {
    app.unmount();
  }
});
