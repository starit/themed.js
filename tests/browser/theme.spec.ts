import { type Page, expect, test } from '@playwright/test';
import type { ThemeManager } from '../../packages/core/src/ThemeManager';

declare global {
  interface Window {
    manager: ThemeManager;
  }
}

async function ready(page: Page) {
  await expect(page.locator('#app')).toHaveText('Ready');
}

test('invalid typography cannot replace an active theme or its SSR styles', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  const outcome = await page.evaluate(() => {
    const manager = window.manager;
    const saved = manager.exportTheme('light');
    const css = manager.getSSRStyles('light');
    const broken = JSON.parse(saved);
    broken.tokens.typography = {};
    try {
      manager.importTheme(JSON.stringify(broken));
      return 'accepted';
    } catch {
      return manager.exportTheme('light') === saved &&
        manager.getActive()?.id === 'light' &&
        manager.getSSRStyles('light') === css &&
        document.getElementById('themed-js-styles')?.textContent === css
        ? 'rejected without changes'
        : 'state changed';
    }
  });
  expect(outcome).toBe('rejected without changes');
});

test('invalid second entry leaves a batch unregistered', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  const outcome = await page.evaluate(() => {
    const manager = window.manager;
    const draft = { ...manager.getActive(), id: 'draft' };
    try {
      manager.importThemes(JSON.stringify([draft, { id: 'incomplete' }]));
      return 'accepted';
    } catch {
      return manager.has('draft') ? 'partial import' : 'rejected without changes';
    }
  });
  expect(outcome).toBe('rejected without changes');
});

for (const storage of ['localStorage', 'indexedDB']) {
  test(`${storage}: editing an inactive theme needs no reapply`, async ({ page }) => {
    await page.goto(`/?storage=${storage}`);
    await ready(page);
    await page.evaluate(() => window.manager.updateThemeCustom('dark', { brand: 'Edited' }));
    await page.reload();
    await ready(page);
    const state = await page.evaluate(() => ({
      active: window.manager.getActive()?.id,
      brand: window.manager.get('dark')?.custom?.brand,
    }));
    expect(state).toEqual({ active: 'light', brand: 'Edited' });
  });

  test(`${storage}: generated theme edits survive a real reload`, async ({ page }) => {
    await page.goto(`/?storage=${storage}`);
    await ready(page);
    const id = await page.evaluate(async () => {
      const manager = window.manager;
      const generated = await manager.generate('night');
      manager.updateThemeCustom(generated.id, { brand: 'Edited' });
      await manager.apply(generated.id);
      return generated.id;
    });
    await page.reload();
    await ready(page);
    const active = await page.evaluate(() => window.manager.getActive());
    expect(active?.id).toBe(id);
    expect(active?.custom?.brand).toBe('Edited');
  });

  test(`${storage}: removed AI theme stays gone after reload`, async ({ page }) => {
    await page.goto(`/?storage=${storage}`);
    await ready(page);
    const id = await page.evaluate(async () => (await window.manager.generate('night')).id);
    await page.reload();
    await ready(page);
    expect(await page.evaluate(() => window.manager.getActive()?.id)).toBe(id);
    expect(await page.evaluate((id) => window.manager.unregister(id), id)).toBe(true);
    await page.reload();
    await ready(page);
    expect(
      await page.evaluate(
        (id) => ({
          present: window.manager.has(id),
          active: window.manager.getActive()?.id,
        }),
        id
      )
    ).toEqual({ present: false, active: 'light' });
  });
}

for (const framework of ['react', 'vue']) {
  test(`${framework}: edit and remove via the rendered controls`, async ({ page }) => {
    await page.goto(`/?framework=${framework}`);
    const current = page.locator('output');
    await expect(current).toHaveText('light');
    await page.getByRole('button', { name: 'Switch' }).click();
    await expect(current).toHaveText('dark');
    await page.getByRole('button', { name: 'Edit' }).click();
    await expect.soft(page.locator('#brand')).toHaveText('Edited', { timeout: 1500 });
    await page.getByRole('button', { name: 'Remove' }).click();
    await expect(page.locator('#list')).not.toContainText('dark');
    await expect(page.locator('#themed-js-styles')).toHaveCount(0);
    await expect(current).toHaveText('none', { timeout: 1500 });
  });
}

// Independent WCAG calculation on rendered sRGB, not the library's contrast helpers.
function luminance(css: string) {
  const match = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(css);
  if (!match) throw new Error(`Expected opaque RGB, got ${css}`);
  const [r, g, b] = match.slice(1).map((value) => {
    const s = Number(value) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

for (const id of [
  'light',
  'dark',
  'ocean',
  'forest',
  'sunset',
  'midnight',
  'rose',
  'cyberpunk',
  'ai',
]) {
  test(`${id}: rendered text meets 4.5:1 on page, card and button`, async ({ page }) => {
    await page.goto('/');
    await ready(page);
    const pairs = await page.evaluate(async (id) => {
      if (id === 'ai') await window.manager.generate('night');
      else await window.manager.apply(id);
      return ['body', 'card', 'primary'].map((name) => {
        const { color, backgroundColor } = getComputedStyle(document.getElementById(name)!);
        return { name, color, backgroundColor };
      });
    }, id);
    if (id === 'ai') expect(pairs[0].backgroundColor).toBe('rgb(16, 16, 16)');
    for (const { name, color, backgroundColor } of pairs) {
      const fg = luminance(color);
      const bg = luminance(backgroundColor);
      const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
      expect
        .soft(ratio, `${id} ${name}: ${color} on ${backgroundColor}`)
        .toBeGreaterThanOrEqual(4.5);
    }
  });
}
