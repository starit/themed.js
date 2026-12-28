<p align="center">
  <img src="./assets/themed.svg" width="88" height="88" alt="Themed.js logo">
</p>

<h1 align="center">Themed.js</h1>

<p align="center">
  Generate themes from natural language and apply them as CSS variables.<br>
  For vanilla JavaScript, React, and Vue.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@themed.js/core"><img src="https://img.shields.io/npm/v/@themed.js/core.svg?label=%40themed.js%2Fcore" alt="@themed.js/core on npm"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT license"></a>
</p>

<p align="center">
  <strong><a href="https://starit.me/themed.js/">Try the playground</a></strong> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#ai-providers">AI providers</a> ·
  <a href="#api-reference">API reference</a> ·
  <a href="./examples/next/README.md">Next.js example</a>
</p>

## Features

- **AI generation** — describe a new theme or adjust an existing one. Optionally generate [structured data](#custom-structured-data) alongside the design tokens.
- **Design tokens** — switch between [eight built-in themes](#built-in-themes) or define your own. Use `--themed-*` variables for colors, typography, spacing, radius, shadows, and transitions.
- **Persistence** — restore the last selection with localStorage, store theme data in IndexedDB, or disable storage. [Import and export themes](#theme-export--import) as JSON.
- **Server rendering** — [render the initial CSS](#server-side-rendering-ssr) before the client initializes.
- **Contrast** — built-in and AI-generated themes target a 4.5:1 ratio for primary and secondary text on page and surface backgrounds, and for inverse text on primary buttons.

## Packages

| Package | Description |
|---------|-------------|
| [`@themed.js/core`](./packages/core/README.md) | TypeScript theme manager, AI providers, and storage. No runtime dependencies. |
| [`@themed.js/react`](./packages/react/README.md) | React 18+ provider, hooks, and `ThemeScript` |
| [`@themed.js/vue`](./packages/vue/README.md) | Vue 3.4+ plugin and composables |

## Quick Start

### Installation

Choose one setup. Built-in themes work without an API key.

```bash
# Core only (vanilla JS)
pnpm add @themed.js/core

# With React
pnpm add @themed.js/core @themed.js/react

# With Vue
pnpm add @themed.js/core @themed.js/vue
```

### Vanilla JavaScript

```js
import { createThemed } from '@themed.js/core';

const themed = createThemed({ defaultTheme: 'light' });
await themed.init();
await themed.apply('ocean');
```

`init()` restores a saved selection when available. `apply()` switches themes and updates the CSS variables on `:root` by default.

```css
body {
  background: var(--themed-color-background);
  color: var(--themed-color-text-primary);
}
```

### Generate a theme with AI

With the [Chrome extension proxy](#using-the-chrome-extension-proxy) installed and configured, use the same manager in the browser:

```js
themed.configureAI({ provider: 'extension' });
const theme = await themed.generate('A misty forest at dawn with warm amber accents');
```

`generate()` registers, applies, and saves the theme by default. To use your own provider key, keep it on the server. See the [Next.js example](./examples/next/README.md) for a working API route.

### React

```tsx
import { ThemeProvider, useTheme } from '@themed.js/react';

export default function App() {
  return (
    <ThemeProvider defaultTheme="light">
      <ThemeSwitcher />
    </ThemeProvider>
  );
}

function ThemeSwitcher() {
  const { theme, themes, apply } = useTheme();

  return themes.map(t => (
    <button type="button" key={t.id} aria-pressed={theme?.id === t.id} onClick={() => apply(t.id)}>
      {t.name}
    </button>
  ));
}
```

### Vue 3

```typescript
// main.ts
import { createApp } from 'vue';
import { themedPlugin } from '@themed.js/vue';
import App from './App.vue';

createApp(App).use(themedPlugin, { defaultTheme: 'light' }).mount('#app');
```

```vue
<!-- App.vue -->
<script setup>
import { useTheme } from '@themed.js/vue';

const { theme, themes, apply } = useTheme();
</script>

<template>
  <button
    v-for="t in themes"
    :key="t.id"
    type="button"
    :aria-pressed="theme?.id === t.id"
    @click="apply(t.id)"
  >
    {{ t.name }}
  </button>
</template>
```

Both bindings expose `useAITheme()` for generation and adjustments. See [React hooks](#react-hooks) and [Vue composables](#vue-composables).

## Using CSS Variables

```css
.button {
  background-color: var(--themed-color-primary);
  color: var(--themed-color-text-inverse);
  font-family: var(--themed-font-family-sans);
  font-size: var(--themed-font-size-base);
}

.card {
  background-color: var(--themed-color-surface);
  border: 1px solid var(--themed-color-border);
}
```

## Custom Structured Data

Themes have an optional `custom` field — an arbitrary JSON object persisted through storage, export/import, and AI generation.

### Attach custom data to an existing theme

```typescript
// Vanilla
themed.updateThemeCustom('ocean', {
  brandName: 'Acme Corp',
  tone: 'professional',
  audience: 'enterprise',
});
```

```tsx
import { useTheme } from '@themed.js/react';

function AttachBrand() {
  const { theme, updateThemeCustom } = useTheme();
  if (!theme) return null;
  return (
    <button type="button" onClick={() => updateThemeCustom(theme.id, { brandName: 'Acme' })}>
      Attach brand
    </button>
  );
}
```

```vue
<!-- Vue -->
<script setup>
import { useTheme } from '@themed.js/vue';

const { theme, updateThemeCustom } = useTheme();

function attach(custom) {
  if (theme.value) updateThemeCustom(theme.value.id, custom);
}
</script>

<template>
  <button type="button" :disabled="!theme" @click="attach({ brandName: 'Acme' })">
    Attach brand
  </button>
</template>
```

### Create a theme with custom data

```typescript
import { createTheme, lightTheme } from '@themed.js/core';

const theme = createTheme({
  id: 'brand',
  name: 'Brand Theme',
  tokens: lightTheme.tokens,
  custom: {
    brandName: 'Acme Corp',
    primaryUsage: 'Marketing site',
  },
});
```

### Generate custom data with AI

Pass a `customSchema` when generating a theme. It can be a natural-language description or a JSON skeleton with placeholder values:

```typescript
// Natural language
const theme = await themed.generate('A warm startup theme', {
  customSchema: 'Brand guidelines with company name, tagline, tone of voice, and target audience',
});

// JSON skeleton — AI fills in the values to match the theme
const theme2 = await themed.generate('A dark fintech theme', {
  customSchema: '{ "brandName": "...", "tone": "...", "audience": "..." }',
});

console.log(theme2.custom);
// Example: { brandName: 'Ledger', tone: 'Precise', audience: 'Finance teams' }
```

`updateThemeCustom()` refreshes React and Vue consumers without switching themes. By default, edits are saved even for inactive themes. When a saved ID matches an app-provided or built-in theme, the current definition keeps its tokens and restores the saved `custom` data.

With automatic saving enabled, `unregister()` also removes the saved copy and clears its selection. Built-in and app-provided definitions are registered again on startup. Set `storage.autoSave: false` for in-memory changes only.

## Theme Export / Import

### Export

```typescript
// Single theme → JSON string
const json = themed.exportTheme('midnight');

// Multiple themes → bundle JSON ({ version, exportedAt, themes })
const bundle = themed.exportThemes(['light', 'dark', 'midnight']);

// All registered themes
const all = themed.exportThemes();
```

In the browser you can trigger a file download:

```typescript
const blob = new Blob([json], { type: 'application/json' });
const url = URL.createObjectURL(blob);
const a = Object.assign(document.createElement('a'), { href: url, download: 'midnight.json' });
a.click();
URL.revokeObjectURL(url);
```

### Import

```typescript
// Single theme from a JSON string (or file contents)
const theme = themed.importTheme(json);

// Bundle produced by exportThemes(), or a plain JSON array of themes
const themes = themed.importThemes(bundle);

// Load a bundle from <input type="file" id="themes">
const input = document.querySelector<HTMLInputElement>('#themes');
input?.addEventListener('change', async () => {
  const file = input.files?.[0];
  if (file) themed.importThemes(await file.text());
});
```

`importTheme` / `importThemes` validate metadata and nested token groups before registering anything. If any item is invalid, the entire batch is rejected. Applying an imported user or AI theme saves it by default.

---

## Server-Side Rendering (SSR)

CSS injection is a no-op on the server (no `document`). Use the SSR utilities to inject initial styles into the HTML response and prevent a flash of unstyled content (FOUC).

### React — `ThemeScript`

```tsx
import type { ReactNode } from 'react';
import { ThemeScript, ThemeProvider } from '@themed.js/react';

export default function Document({ children }: { children: ReactNode }) {
  return (
    <html>
      <head>
        <ThemeScript defaultTheme="light" />
      </head>
      <body>
        <ThemeProvider defaultTheme="light">{children}</ThemeProvider>
      </body>
    </html>
  );
}
```

For the Next.js App Router, see the [server layout](./examples/next/src/app/layout.tsx) and [client provider](./examples/next/src/app/page.tsx).

### Vue / Nuxt — `getSSRStyles`

```typescript
// plugins/themed.server.ts
import { getSSRStyles, builtinThemes } from '@themed.js/core';

export default defineNuxtPlugin(() => {
  useHead({
    style: [{ id: 'themed-js-styles', innerHTML: getSSRStyles('light', builtinThemes) }],
  });
});
```

### Vanilla SSR

```typescript
import { getSSRStyles, builtinThemes } from '@themed.js/core';

const css = getSSRStyles('light', builtinThemes);
// inject into <style id="themed-js-styles"> in your HTML template
```

> The `id="themed-js-styles"` is required — the client-side injector finds and updates this element on hydration, preventing duplicate tags.

## Built-in Themes

Pass one of these IDs to `apply()` or `defaultTheme`:

`light` · `dark` · `ocean` · `forest` · `sunset` · `midnight` · `rose` · `cyberpunk`

## AI Providers

Choose a provider with `ai.provider`. If you omit `model`, Themed.js uses the [defaults defined in core](./packages/core/src/types/options.ts). Pass an explicit model ID to override the default.

| Provider | `provider` | Default model |
|----------|------------|---------------|
| OpenAI | `openai` | `gpt-6-luna` |
| Anthropic Claude | `claude` | `claude-sonnet-5-5` |
| Google Gemini | `gemini` | `gemini-4-hydrogen` |
| Groq | `groq` | `openai/gpt-oss-120b` |
| Moonshot (Kimi) | `moonshot` | `kimi-k3.1-pro` |
| DeepSeek | `deepseek` | `deepseek-flash` |

Import `defaultAIModels` from `@themed.js/core` to read the defaults for your installed version. `themed.getAIConfig()` returns the configured provider and model, or `null` if AI is not configured.

### Server-side generation

```typescript
// Node.js — do not bundle your provider key into client code.
import { createThemed } from '@themed.js/core';

const apiKey = process.env.AI_API_KEY;
if (!apiKey) throw new Error('Set AI_API_KEY on the server');

const themed = createThemed({
  ai: { provider: 'openai', apiKey },
  storage: { type: 'none' },
});

const theme = await themed.generate('A quiet reading room at dusk', { autoApply: false });
```

Set `baseURL` for a regional endpoint such as `https://api.moonshot.cn/v1`. For an OpenAI-compatible endpoint, use `custom` instead:

```typescript
themed.configureAI({ provider: 'custom', endpoint: 'https://example.com/v1/chat/completions' });
```

### Using the Chrome Extension Proxy

The `extension` provider delegates all LLM calls to the **Themed LLM Secure Proxy** Chrome extension via `window.ThemedLLM`. Your API key never appears in page code — it is stored and used only inside the extension.

**Setup:**

1. Install (or load unpacked) the **Themed LLM Secure Proxy** Chrome extension.
2. Open the extension's options page and configure your AI provider, model, and API key.
3. Use `provider: 'extension'` in your app — no `apiKey`, `model`, or `baseURL` needed:

```typescript
import { createThemed } from '@themed.js/core';

const themed = createThemed({
  defaultTheme: 'light',
  ai: {
    provider: 'extension',
  },
});

await themed.init();
const theme = await themed.generate('A warm sunset theme');
// All LLM traffic goes through the extension — no key in this page.
```

If the extension isn't detected when `generate()` is called:

```
Themed LLM Proxy extension is not detected.
Install it or load it unpacked, then refresh the page.
```

## API Reference

### ThemeManager

These are individual API calls, not a sequence to run in order.

```typescript
const themed = createThemed(options);

// Lifecycle
await themed.init();

// Theme management
themed.register(theme);               // Register a theme
themed.registerMany([...themes]);     // Register multiple themes
themed.unregister(themeId);          // Remove a theme → returns boolean (false if not found)
await themed.apply(themeId);         // Apply a theme by ID
themed.getActive();                  // Get the currently active Theme
themed.get(themeId);                 // Get a theme by ID
themed.getAll();                     // Get all registered themes
themed.has(themeId);                 // Check if a theme is registered

// Custom structured data
themed.updateThemeCustom(themeId, custom);  // Set custom data on a theme
// React and Vue refresh automatically; no need to reapply the theme.

// AI generation
await themed.generate(prompt, generateOptions); // Second argument is optional
// options.customSchema  — natural language or JSON skeleton for custom data to co-generate
// options.autoApply    — auto-apply after generation (default: true)
// options.autoSave     — auto-save to storage after generation (default: true)
// options.baseTheme    — adjust an existing theme instead of generating from scratch

// Export / Import
themed.exportTheme(themeId)           // → JSON string (single theme)
themed.exportThemes(themeIds)         // Omit themeIds to export all registered themes
themed.importTheme(json)              // parse + validate + register, returns Theme
themed.importThemes(json)             // accepts bundle or plain array, returns Theme[]

// Runtime configuration
themed.configureAI(aiOptions);       // Configure AI at runtime (e.g. after user enters API key)
themed.configureStorage(opts);       // Reconfigure storage
themed.configureCSS(opts);           // Reconfigure CSS variable injection

// Events
themed.on('theme:changed',      ({ theme, previousTheme }) => {});
themed.on('theme:registered',   ({ theme }) => {});
themed.on('theme:unregistered', ({ themeId }) => {});
themed.on('theme:generating',   ({ prompt }) => {});
themed.on('theme:generated',    ({ theme, prompt, duration }) => {});
themed.on('theme:error',        ({ error, context }) => {});
themed.off(event, handler);

// Clean up when the manager is no longer needed
themed.destroy();
```

See the [event contract](./docs/EVENTS.md) for payloads, timing, and storage event support.

### Theme Type

```typescript
interface Theme {
  id: string;
  name: string;
  description?: string;
  tokens: ThemeTokens;
  custom?: Record<string, unknown>;  // arbitrary JSON attached to this theme
  meta: {
    version: string;
    createdAt: number;
    updatedAt?: number;
    source: 'builtin' | 'user' | 'ai';
    aiPrompt?: string;
    aiModel?: string;
  };
}
```

### Design Tokens

```typescript
interface ThemeTokens {
  colors: {
    primary: string;
    secondary: string;
    accent: string;
    background: string;
    surface: string;
    error: string;
    warning: string;
    success: string;
    info: string;
    textPrimary: string;
    textSecondary: string;
    textDisabled: string;
    textInverse: string;
    border: string;
    borderLight: string;
    borderDark: string;
  };
  typography: {
    fontFamily: { sans: string; serif: string; mono: string };
    fontSize:   { xs: string; sm: string; base: string; lg: string; xl: string; '2xl': string; '3xl': string };
    fontWeight: { light: number; normal: number; medium: number; semibold: number; bold: number };
    lineHeight: { tight: number; normal: number; relaxed: number };
  };
  spacing?: {
    none: string; xs: string; sm: string; md: string; lg: string; xl: string; '2xl': string;
  };
  radius?: {
    none: string; sm: string; md: string; lg: string; full: string;
  };
  shadow?: {
    none: string; sm: string; md: string; lg: string;
  };
  transition?: {
    fast: string; normal: string; slow: string;
  };
}
```

### GenerateOptions

```typescript
interface GenerateOptions {
  /** Auto-apply the generated theme (default: true) */
  autoApply?: boolean;
  /** Auto-save to storage (default: true) */
  autoSave?: boolean;
  /** Base theme to adjust instead of generating from scratch */
  baseTheme?: Theme;
  /**
   * Describe custom structured data to generate alongside the theme tokens.
   * Accepts natural language or a JSON skeleton with placeholder values.
   *
   * @example "Brand guidelines with name, tone, and target audience"
   * @example '{ "brandName": "...", "tone": "...", "audience": "..." }'
   */
  customSchema?: string;
}
```

### ThemeManagerOptions

Full options for `createThemed()`:

```typescript
interface ThemeManagerOptions {
  defaultTheme?: string;      // default: 'light'
  themes?: Theme[];           // additional themes to register alongside builtins
  ai?: AIOptions;             // AI provider config
  storage?: StorageOptions;
  css?: CSSOptions;
  debug?: boolean;            // log events to console
}

interface StorageOptions {
  type?: 'localStorage' | 'indexedDB' | 'none';  // default: 'localStorage'
  prefix?: string;            // key prefix, default: 'themed'
  dbName?: string;            // IndexedDB database name
  autoSave?: boolean;         // persist selections, themes, edits and removals, default: true
  autoLoad?: boolean;         // restore last theme on init(), default: true
}

interface CSSOptions {
  prefix?: string;            // variable prefix, default: '--themed'
  target?: HTMLElement | null; // injection target, default: document.documentElement
  useRoot?: boolean;          // inject on :root, default: true
}
```

Example — use IndexedDB and a custom variable prefix:

```typescript
const themed = createThemed({
  defaultTheme: 'dark',
  storage: { type: 'indexedDB', dbName: 'my-app-themes' },
  css: { prefix: '--app' },
});
```

### React Hooks

#### `useTheme()`

```typescript
const {
  theme,          // Theme | null — active theme
  themes,         // Theme[]    — all registered themes
  initialized,    // boolean
  apply,          // (themeId: string) => Promise<void>
  register,       // (theme: Theme | ThemeInput) => void
  unregister,     // (themeId: string) => boolean
  has,            // (themeId: string) => boolean
  get,            // (themeId: string) => Theme | undefined
  updateThemeCustom, // (themeId: string, custom: Record<string, unknown>) => void
  exportTheme,    // (themeId: string) => string
  importTheme,    // (json: string) => Theme
} = useTheme();
```

#### `useAITheme()`

```typescript
const {
  generate,       // (prompt: string, opts?: { customSchema?: string }) => Promise<Theme>
  adjust,         // (instruction: string, opts?: { customSchema?: string }) => Promise<Theme>
                  //   adjusts the currently active theme based on instruction
  configureAI,    // (options: AIOptions) => void — set API key at runtime
  isGenerating,   // boolean
  isConfigured,   // boolean
  error,          // Error | null
  modelInfo,      // { provider: string; model?: string } | null
} = useAITheme();
```

### Vue Composables

Same shape as React hooks, but reactive values are wrapped in `ComputedRef`:

```typescript
const { theme, themes, initialized } = useTheme();
// theme      → ComputedRef<Theme | null>
// themes     → ComputedRef<Theme[]>
// initialized → ComputedRef<boolean>

const { isGenerating, isConfigured, error, modelInfo } = useAITheme();
// all four   → ComputedRef<...>
```

`apply`, `generate`, `adjust`, `configureAI`, `register`, `unregister`, `updateThemeCustom`, `exportTheme`, `importTheme` are plain functions (not refs).

---

## Deploying to GitHub Pages

The repo includes a workflow that builds the React, Vue, and Vanilla examples and deploys them to GitHub Pages.

1. **Enable GitHub Pages**  
   In the repo: **Settings → Pages → Build and deployment**:  
   - Source: **GitHub Actions**.

2. **Push to `main`**  
   The workflow runs on every push to `main` (or trigger it manually via **Actions → Deploy to GitHub Pages → Run workflow**).

3. **Open the site**  
   After deployment, the site is at:  
   **https://\<your-username\>.github.io/themed.js/**  
   - Generate a theme or pick a preset on the landing page, then open the React, Vue, or Vanilla demo to inspect the design tokens. On Pages, the demos share your theme selection through local storage.

Use **AI Config** to connect a provider or the Chrome extension. The demos check key format locally, not whether the provider accepts the key. Select **Remember** only if you want the key saved in this browser's localStorage. No API keys are embedded in the Pages build.

## Development

```bash
# Install dependencies
pnpm install

# Build all packages
pnpm build

# Run tests
pnpm test:run

# Browser regressions (first run: install Chromium, or use local Chrome below)
pnpm exec playwright install chromium
pnpm test:browser

# Alternatively, use an installed copy of Google Chrome
PLAYWRIGHT_CHANNEL=chrome pnpm test:browser

# Preview the demo landing page at http://localhost:3000/demos.html
pnpm dev

# Or start individual example apps
cd examples/vanilla && pnpm dev  # Port 3000
cd examples/react && pnpm dev   # Port 3001
cd examples/vue && pnpm dev     # Port 3002
cd examples/next && pnpm dev    # Port 3003
```

The Playwright tests in `tests/browser` exercise imports, real reloads with localStorage and IndexedDB, React and Vue controls, and contrast calculated from browser-computed CSS. They use a fixed AI response and need no API key. To replay the same fixtures against a local commit with the same source layout, set `THEMED_TEST_REF` to its commit hash. This does not switch branches or change your working tree.

### Next.js example (server-side AI proxy)

The `examples/next` app demonstrates generating themes via a Next.js API route so the LLM API key stays on the server and is never sent to the browser. Set `AI_PROVIDER` and `AI_API_KEY` in `examples/next/.env.local` before running. See [examples/next/README.md](examples/next/README.md) for details.

## Publishing (maintainers)

Publishing is **Changesets + GitHub Actions**, in two steps:

1. Commit a changeset (`pnpm changeset`) with the feature and merge to `main`. A green Release job here only opens the **Version Packages** PR — it does not publish.
2. Merge that PR. The next Release job publishes to npm.

Do not run `pnpm changeset:version` locally if you are using CI. Full checklist (Actions PR permission, `NPM_TOKEN` / `NODE_AUTH_TOKEN`, E404): [docs/RELEASE.md](docs/RELEASE.md).

Local one-off: `npm login` then `pnpm release` after applying versions. You must have publish access to the `@themed.js` scope.

## AI Agent Skills

Two skills for Claude Code and compatible agent frameworks:

| Skill | Version | Description |
|-------|---------|-------------|
| `integrate-themed` | 1.1.0 | Install and wire up themed.js in a vanilla, React, or Vue project |
| `generate-theme` | 1.0.0 | Generate a `Theme` object from a text description; outputs TypeScript, no running app needed |

Skills are in [`skills/`](./skills/). Discovery via [`skills/index.json`](./skills/index.json).

**Claude Code** — invoke inside any project:

```
/integrate-themed   — set up themed.js in the current project
/generate-theme     — generate a Theme object from a description
```

## License

[MIT](./LICENSE)
