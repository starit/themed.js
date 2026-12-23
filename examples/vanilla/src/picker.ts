import type { ThemeManager } from '@themed.js/core';
import { palette, randomThemeId } from '../../shared/palettes';
import '../../shared/playground.css';

export function setupPicker(themed: ThemeManager) {
  const page = document.querySelector<HTMLElement>('.container')!;
  const selector = document.getElementById('theme-selector')!;

  function updateSelection() {
    page.dataset.theme = themed.getActive()?.id ?? '';
    for (const button of selector.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.themeId === page.dataset.theme));
    }
  }

  function render() {
    const buttons = themed.getAll().map((theme) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'theme-btn';
      button.dataset.themeId = theme.id;
      const preview = document.createElement('span');
      preview.className = 'palette';
      preview.setAttribute('aria-hidden', 'true');
      for (const token of palette) {
        const stripe = document.createElement('i');
        stripe.style.backgroundColor = theme.tokens.colors[token];
        preview.append(stripe);
      }
      const label = document.createElement('span');
      label.className = 'theme-label';
      label.textContent = theme.name;
      button.append(preview, label);
      button.addEventListener('click', () => themed.apply(theme.id));
      return button;
    });
    selector.replaceChildren(...buttons);
    updateSelection();
  }

  document.querySelector('.shuffle')!.addEventListener('click', () => {
    const id = randomThemeId(themed.getAll(), themed.getActive()?.id);
    if (id) themed.apply(id);
  });
  themed.on('theme:changed', updateSelection);
  themed.on('theme:registered', render);
  render();
}
