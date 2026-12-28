import type { ThemeManager, ThemedLLMProxy } from '@themed.js/core';
import {
  type DemoProvider as Provider,
  apiKeyError,
  readAIConfig,
  AI_CONFIG_STORAGE_KEY as storageKey,
} from '../../shared/aiConfig';
import configForm from './ai-config.html?raw';

function configure(themed: ThemeManager, provider: Provider, apiKey: string) {
  if (provider === 'extension') {
    themed.configureAI({ provider, timeout: 60000 });
  } else {
    themed.configureAI({ provider, apiKey, timeout: 60000 });
  }
}

function restoreConfig(themed: ThemeManager) {
  const extension = (window as Window & { ThemedLLM?: ThemedLLMProxy }).ThemedLLM;
  if (extension?.chat) {
    configure(themed, 'extension', '');
    const banner = document.getElementById('ai-extension-status');
    const detail = document.getElementById('ai-extension-status-detail');
    if (banner && detail) {
      const info = extension.getInfo?.();
      const description = [info?.provider, info?.model].filter(Boolean).join(' · ');
      detail.textContent = description ? ` — ${description}` : '';
      banner.hidden = false;
    }
    return false;
  }

  const saved = readAIConfig();
  if (!saved) return false;
  configure(themed, saved.provider, saved.apiKey ?? '');
  return true;
}

// The landing page uses a dialog; the Vanilla example keeps its inline settings.
export function setupGenerator(themed: ThemeManager) {
  const settings = document.getElementById('ai-settings')!;
  settings.innerHTML = configForm;
  const dialog = document.querySelector<HTMLDialogElement>('#ai-config-dialog');
  const toggle = document.getElementById('ai-config-toggle');
  const provider = document.querySelector<HTMLSelectElement>('#ai-config-provider')!;
  const key = document.querySelector<HTMLInputElement>('#ai-config-key')!;
  const keyError = document.getElementById('ai-key-error')!;
  const remember = document.querySelector<HTMLInputElement>('#ai-config-remember')!;
  const save = document.querySelector<HTMLButtonElement>('#ai-config-save')!;
  const clear = document.getElementById('ai-config-clear')!;
  const hint = document.getElementById('ai-setup-hint')!;
  const badge = document.getElementById('model-badge')!;
  const prompt = document.querySelector<HTMLInputElement>('#ai-prompt')!;
  const generate = document.querySelector<HTMLButtonElement>('#ai-generate')!;
  const label = generate.textContent;
  const status = document.getElementById('status')!;
  const schema = document.querySelector<HTMLTextAreaElement>('#ai-custom-schema');
  const schemaToggle = document.getElementById('ai-custom-schema-toggle');
  const schemaPanel = document.getElementById('ai-custom-schema-panel');

  remember.checked = restoreConfig(themed);
  provider.value = themed.getAIConfig()?.provider ?? 'openai';
  settings.hidden = !dialog && !!themed.getAIConfig();

  function updateFields() {
    const isExtension = provider.value === 'extension';
    key.hidden = isExtension;
    document.getElementById('ai-config-hint')!.hidden = isExtension;
    document.getElementById('ai-extension-info')!.hidden = !isExtension;
    const error = apiKeyError(provider.value as Provider, key.value);
    keyError.textContent = key.value ? error : '';
    key.setAttribute('aria-invalid', String(!!keyError.textContent));
    save.disabled = !!error;
  }

  function updateControls() {
    const config = themed.getAIConfig();
    const name = Array.from(provider.options).find(
      (option) => option.value === config?.provider
    )?.label;
    if (toggle) {
      toggle.textContent = `${settings.hidden ? '▶' : '▼'} AI Config (${name ?? 'not set'})`;
      toggle.setAttribute('aria-expanded', String(!settings.hidden));
    }
    badge.hidden = !config;
    badge.textContent = [name, config?.model].filter(Boolean).join(' · ');
    clear.hidden = !config;
    hint.hidden = !!config;
    prompt.required = !!config;
    if (config) prompt.removeAttribute('aria-describedby');
    else prompt.setAttribute('aria-describedby', dialog ? 'ai-setup-hint ai-open-config' : hint.id);
    // On the homepage the primary action can also open setup, without sending a request.
    generate.disabled = prompt.disabled || (!dialog && !config);
  }

  function openSettings() {
    settings.hidden = false;
    dialog?.showModal();
    updateControls();
    (key.hidden ? provider : key).focus();
  }

  toggle?.addEventListener('click', () => {
    settings.hidden = !settings.hidden;
    updateControls();
  });
  document.getElementById('ai-open-config')!.addEventListener('click', openSettings);
  provider.addEventListener('change', updateFields);
  key.addEventListener('input', updateFields);
  clear.addEventListener('click', () => {
    localStorage.removeItem(storageKey);
    window.location.reload();
  });
  document.getElementById('ai-config-form')!.addEventListener('submit', (event) => {
    event.preventDefault();
    updateFields();
    if (save.disabled) return;
    const selected = provider.value as Provider;
    const apiKey = selected === 'extension' ? undefined : key.value.trim();
    configure(themed, selected, apiKey ?? '');
    if (remember.checked) {
      localStorage.setItem(storageKey, JSON.stringify({ provider: selected, apiKey }));
    } else {
      localStorage.removeItem(storageKey);
    }
    key.value = '';
    if (dialog) dialog.close();
    else settings.hidden = true;
    updateFields();
    updateControls();
    prompt.focus();
  });

  if (schemaToggle && schemaPanel) {
    schemaToggle.addEventListener('click', () => {
      schemaPanel.hidden = !schemaPanel.hidden;
      schemaToggle.childNodes[0].textContent = `${schemaPanel.hidden ? '▼' : '▲'} Custom structure `;
    });
  }

  document.getElementById('ai-prompt-form')!.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (generate.disabled) return;
    if (!themed.getAIConfig()) return openSettings();
    const text = prompt.value.trim();
    if (!text) return prompt.focus();
    const customSchema = schema?.value.trim();
    prompt.disabled = true;
    generate.disabled = true;
    generate.textContent = 'Generating…';
    status.className = '';
    status.textContent = '';
    try {
      const theme = await themed.generate(text, customSchema ? { customSchema } : undefined);
      status.textContent = `Generated theme: ${theme.name}`;
      prompt.value = '';
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : 'Theme generation failed.';
      status.className = 'error';
    } finally {
      prompt.disabled = false;
      generate.textContent = label;
      updateControls();
    }
  });

  updateFields();
  updateControls();
}
