import { createThemed } from '@themed.js/core';
import { setupGenerator } from './generator';
import { setupPicker } from './picker';

// No API key in build - users enter their own key in the demo UI (safe for GitHub Pages)
const themed = createThemed({ defaultTheme: 'light' });

// Initialize and render
async function init() {
  await themed.init();

  setupPicker(themed);
  renderColorPreview();
  themed.on('theme:changed', renderColorPreview);

  const generator = document.getElementById('generator')!;
  const toggle = document.querySelector('.generate-toggle')!;
  toggle.addEventListener('click', () => {
    generator.hidden = !generator.hidden;
    toggle.setAttribute('aria-expanded', String(!generator.hidden));
  });

  setupGenerator(themed);
}

// Format color value to hex display (ensure # prefix)
function toHexDisplay(value: string): string {
  const hex = /^#?([a-f\d]{6}|[a-f\d]{3})$/i.exec(value);
  if (hex) return value.startsWith('#') ? value : `#${value}`;
  const rgb = /^rgb\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i.exec(value);
  if (rgb) {
    const r = Number(rgb[1]).toString(16).padStart(2, '0');
    const g = Number(rgb[2]).toString(16).padStart(2, '0');
    const b = Number(rgb[3]).toString(16).padStart(2, '0');
    return `#${r}${g}${b}`;
  }
  return value;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
/** Parse the first font name from a CSS font-family value */
function getFirstFontName(stack: string): string {
  const first = stack.split(',')[0].trim();
  return first.replace(/^['"]|['"]$/g, '') || first;
}

function downloadThemeTokens() {
  const theme = themed.getActive();
  if (!theme) return;
  const json = themed.exportTheme(theme.id);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${theme.name.replace(/\s+/g, '-')}-theme.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function showViewJsonModal() {
  const theme = themed.getActive();
  if (!theme) return;
  const json = themed.exportTheme(theme.id);
  const overlay = document.createElement('div');
  overlay.className = 'json-modal-overlay';
  const modal = document.createElement('div');
  modal.className = 'json-modal';
  modal.innerHTML = `
    <div class="json-modal-header">
      <h4>Theme JSON</h4>
      <button type="button" class="json-modal-close">Close</button>
    </div>
    <pre class="json-modal-body">${escapeHtml(json)}</pre>
  `;
  overlay.appendChild(modal);
  const close = () => {
    overlay.remove();
  };
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  modal.querySelector('.json-modal-close')!.addEventListener('click', close);
  document.body.appendChild(overlay);
}

function showImportJsonModal() {
  const overlay = document.createElement('div');
  overlay.className = 'json-modal-overlay';
  const modal = document.createElement('div');
  modal.className = 'json-modal json-modal-import';
  const textarea = document.createElement('textarea');
  textarea.className = 'json-import-textarea';
  textarea.placeholder = 'Paste JSON or use "Choose file". Format: { "theme": { "id", "name" }, "tokens": { ... } }';
  textarea.rows = 10;
  const errorEl = document.createElement('p');
  errorEl.className = 'json-import-error';
  errorEl.style.display = 'none';
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.json,application/json';
  fileInput.className = 'json-import-file';
  fileInput.style.display = 'none';
  modal.innerHTML = `
    <div class="json-modal-header">
      <h4>Import theme from JSON</h4>
      <button type="button" class="json-modal-close">Close</button>
    </div>
    <div class="json-modal-body">
      <label class="json-import-file-label">Choose file</label>
      <div style="display:contents"></div>
    </div>
  `;
  const body = modal.querySelector('.json-modal-body')!;
  const label = body.querySelector('label')!;
  label.appendChild(fileInput);
  body.appendChild(textarea);
  body.appendChild(errorEl);
  const submitBtn = document.createElement('button');
  submitBtn.type = 'button';
  submitBtn.className = 'json-import-submit';
  submitBtn.textContent = 'Import and apply';
  body.appendChild(submitBtn);
  overlay.appendChild(modal);

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      textarea.value = String(reader.result);
      errorEl.style.display = 'none';
      errorEl.textContent = '';
    };
    reader.readAsText(file);
    fileInput.value = '';
  });

  const close = () => overlay.remove();
  const doImport = () => {
    const text = textarea.value.trim();
    if (!text) return;
    errorEl.style.display = 'none';
    errorEl.textContent = '';
    try {
      const imported = themed.importTheme(text);
      themed.apply(imported.id);
      close();
    } catch (e) {
      errorEl.textContent = e instanceof Error ? e.message : 'Invalid theme JSON';
      errorEl.style.display = 'block';
    }
  };

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  modal.querySelector('.json-modal-close')!.addEventListener('click', close);
  submitBtn.addEventListener('click', doImport);
  label.addEventListener('click', (e) => e.stopPropagation());
  document.body.appendChild(overlay);
}

function renderPills(entries: [string, string | number][]): string {
  if (entries.length === 0) return '';
  return `
    <div class="theme-token-pills">
      ${entries
        .map(
          ([key, value]) => `
        <span class="theme-token-pill" title="${String(value).replace(/"/g, '&quot;')}">
          <span class="theme-token-pill-key">${key}</span>
          <span class="theme-token-pill-value">${String(value).length > 12 ? String(value).slice(0, 12) + '…' : String(value)}</span>
        </span>`
        )
        .join('')}
    </div>`;
}

// Render theme preview (colors + typography + spacing + radius + shadow + transition)
function renderColorPreview() {
  const container = document.getElementById('theme-preview')!;
  const currentName = document.querySelector('#color-card-header h3 span')!;
  const actionsEl = document.getElementById('current-theme-actions')!;
  const theme = themed.getActive();

  if (!theme) {
    container.innerHTML = '<p>No theme selected</p>';
    currentName.textContent = 'None';
    (actionsEl as HTMLElement).style.display = 'none';
    const customStructureEl = document.getElementById('custom-structure-section');
    if (customStructureEl) (customStructureEl as HTMLElement).style.display = 'none';
    return;
  }

  const { tokens } = theme;
  const colorEntries = Object.entries(tokens.colors);
  const spacingEntries = tokens.spacing ? (Object.entries(tokens.spacing) as [string, string][]) : [];
  const radiusEntries = tokens.radius ? (Object.entries(tokens.radius) as [string, string][]) : [];
  const shadowEntries = tokens.shadow ? Object.entries(tokens.shadow) : [];
  const transitionEntries = tokens.transition
    ? (Object.entries(tokens.transition) as [string, string][])
    : [];

  const ff = tokens.typography?.fontFamily;
  const typographyHtml =
    ff && (ff.sans ?? ff.serif ?? ff.mono)
      ? `
    <div class="theme-tokens-section">
      <h4 class="theme-tokens-section-title">Typography</h4>
      <div class="theme-typography-preview">
        ${ff.sans ? `<div class="theme-font-sample" style="font-family: ${ff.sans}"><span class="theme-font-label">Sans</span><span class="theme-font-first">Primary: ${escapeHtml(getFirstFontName(ff.sans))}</span><span class="theme-font-value">The quick brown fox</span></div>` : ''}
        ${ff.serif ? `<div class="theme-font-sample" style="font-family: ${ff.serif}"><span class="theme-font-label">Serif</span><span class="theme-font-first">Primary: ${escapeHtml(getFirstFontName(ff.serif))}</span><span class="theme-font-value">The quick brown fox</span></div>` : ''}
        ${ff.mono ? `<div class="theme-font-sample" style="font-family: ${ff.mono}"><span class="theme-font-label">Mono</span><span class="theme-font-first">Primary: ${escapeHtml(getFirstFontName(ff.mono))}</span><span class="theme-font-value">The quick brown fox</span></div>` : ''}
      </div>
    </div>`
      : '';

  const colorsHtml = `
    <div class="theme-tokens-block">
      <h4 class="theme-tokens-section-title">Colors</h4>
      <div class="color-preview">
        ${colorEntries
          .map(
            ([name, value]) => `
          <div class="color-swatch">
            <div class="swatch" style="background-color: ${value}"></div>
            <span class="label">${formatColorName(name)}</span>
            <span class="hex">${toHexDisplay(value)}</span>
          </div>`
          )
          .join('')}
      </div>
    </div>`;

  let row1 = '';
  if (spacingEntries.length > 0 || radiusEntries.length > 0) {
    row1 = `
    <div class="theme-tokens-row">
      ${spacingEntries.length > 0 ? `<div class="theme-tokens-section"><h4 class="theme-tokens-section-title">Spacing</h4>${renderPills(spacingEntries)}</div>` : ''}
      ${radiusEntries.length > 0 ? `<div class="theme-tokens-section"><h4 class="theme-tokens-section-title">Radius</h4>${renderPills(radiusEntries)}</div>` : ''}
    </div>`;
  }

  let row2 = '';
  if (transitionEntries.length > 0 || shadowEntries.length > 0) {
    const shadowHtml =
      shadowEntries.length > 0
        ? `<div class="theme-tokens-section">
        <h4 class="theme-tokens-section-title">Shadow</h4>
        <div class="theme-shadow-preview">
          ${shadowEntries
            .map(
              ([key, value]) => `
            <div class="theme-shadow-swatch" style="box-shadow: ${value}" title="${String(value).replace(/"/g, '&quot;')}">
              <span class="theme-shadow-label">${key}</span>
            </div>`
            )
            .join('')}
        </div>
      </div>`
        : '';
    row2 = `
    <div class="theme-tokens-row">
      ${transitionEntries.length > 0 ? `<div class="theme-tokens-section"><h4 class="theme-tokens-section-title">Transition</h4>${renderPills(transitionEntries)}</div>` : ''}
      ${shadowHtml}
    </div>`;
  }

  currentName.textContent = theme.name;
  (actionsEl as HTMLElement).style.display = '';

  const customDataHtml =
    theme.custom != null && typeof theme.custom === 'object' && !Array.isArray(theme.custom) && Object.keys(theme.custom).length > 0
      ? `
    <div class="theme-tokens-section custom-data-section">
      <h4 class="theme-tokens-section-title">Custom data</h4>
      <pre class="custom-data-pre">${escapeHtml(JSON.stringify(theme.custom, null, 2))}</pre>
    </div>`
      : '';

  const customStructureEl = document.getElementById('custom-structure-section');
  if (customStructureEl) (customStructureEl as HTMLElement).style.display = '';

  const textarea = document.getElementById('custom-structure-textarea') as HTMLTextAreaElement | null;
  const errorEl = document.getElementById('custom-structure-error') as HTMLElement | null;
  if (textarea) {
    const c = theme.custom;
    if (c != null && typeof c === 'object' && !Array.isArray(c) && Object.keys(c).length > 0) {
      textarea.value = JSON.stringify(c, null, 2);
    } else {
      textarea.value = '';
    }
  }
  if (errorEl) { errorEl.textContent = ''; errorEl.style.display = 'none'; }

  container.innerHTML = [colorsHtml, typographyHtml, row1, row2, customDataHtml].filter(Boolean).join('');
}

// Format color name for display
function formatColorName(name: string): string {
  return name.replace(/([A-Z])/g, ' $1').trim();
}

function handleAttachCustom() {
  const textarea = document.getElementById('custom-structure-textarea') as HTMLTextAreaElement;
  const errorEl = document.getElementById('custom-structure-error')!;
  const theme = themed.getActive();
  if (!theme) return;
  errorEl.textContent = '';
  errorEl.style.display = 'none';
  try {
    const parsed = JSON.parse(textarea.value.trim());
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      errorEl.textContent = 'Root must be a plain object';
      errorEl.style.display = 'block';
      return;
    }
    themed.updateThemeCustom(theme.id, parsed as Record<string, unknown>);
    themed.apply(theme.id);
  } catch {
    errorEl.textContent = 'Invalid JSON';
    errorEl.style.display = 'block';
  }
}

// Setup Current Theme action buttons (after DOM ready; ids set in index.html)
document.getElementById('view-json')!.addEventListener('click', showViewJsonModal);
document.getElementById('download-colors')!.addEventListener('click', downloadThemeTokens);
document.getElementById('import-json')!.addEventListener('click', showImportJsonModal);
document.getElementById('attach-custom-btn')!.addEventListener('click', handleAttachCustom);

// Start the app
init();
