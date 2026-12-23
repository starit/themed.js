# Themed.js

[![npm version](https://img.shields.io/npm/v/@themed.js/core.svg)](https://www.npmjs.com/package/@themed.js/core)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)

**[Demo →](https://starit.me/themed.js)**

**AI-generated themes for modern frontends.**

Themed.js lets users generate personalized frontend themes from natural language prompts.

## Features

- **Framework Agnostic** — vanilla JS, React, Vue
- **AI Generation** — describe a theme in plain text; supports OpenAI, Claude, Gemini, Groq, DeepSeek, Moonshot, and a Chrome extension proxy
- **Custom Structured Data** — attach arbitrary JSON to any theme; AI can generate it alongside tokens
- **CSS Variables** — all tokens injected as `--themed-*` custom properties
- **Built-in Themes** — 8 themes included
- **TypeScript** — full type definitions across all packages
- **Persistent** — localStorage and IndexedDB, configurable
- **WCAG** — built-in and AI-generated themes target AA (4.5:1) for primary and secondary text on page and surface backgrounds, and inverse text on primary buttons

## Packages

| Package | Description |
|---------|-------------|
| `@themed.js/core` | Core library with theme management, AI integration, and storage |
| `@themed.js/react` | React bindings with hooks and context provider |
| `@themed.js/vue` | Vue 3 bindings with composables and plugin |

## Quick Start

### Installation

```bash
# Core only (vanilla JS)
pnpm add @themed.js/core

# With React
pnpm add @themed.js/core @themed.js/react

# With Vue
pnpm add @themed.js/core @themed.js/vue
```

### Vanilla JavaScript

```typescript
import { createThemed } from '@themed.js/core';

const themed = createThemed({
  defaultTheme: 'light',
  ai: {
    provider: 'openai',
    apiKey: 'sk-xxx',
  },
});

await themed.init();

// Switch themes
themed.apply('dark');

// Generate AI theme
const theme = await themed.generate('A warm autumn sunset theme');

// Generate with custom structured data
const theme2 = await themed.generate('A corporate blue theme', {
  customSchema: 'Brand guidelines with name, tone of voice, and target audience',
});
// theme2.custom → { "brandName": "...", "tone": "...", "audience": "..." }
```

### React

```tsx
import { ThemeProvider, useTheme, useAITheme } from '@themed.js/react';

function App() {
  return (
    <ThemeProvider
      defaultTheme="light"
      ai={{ provider: 'openai', apiKey: 'sk-xxx' }}
    >
      <MyApp />
    </ThemeProvider>
  );
}

function ThemeSwitcher() {
  const { themes, apply } = useTheme();
  const { generate, isGenerating } = useAITheme();

  return (
    <div>
      {themes.map(t => (
        <button key={t.id} onClick={() => apply(t.id)}>
          {t.name}
        </button>
      ))}
      <button onClick={() => generate('Ocean sunset')}>
        AI Generate
      </button>
    </div>
  );
}
```

### Vue 3

```vue
<script setup>
import { useTheme, useAITheme } from '@themed.js/vue';

const { themes, apply } = useTheme();
const { generate, isGenerating } = useAITheme();
</script>

<template>
  <button
    v-for="t in themes"
    :key="t.id"
    @click="apply(t.id)"
  >
    {{ t.name }}
  </button>
</template>
```

```typescript
// main.ts
import { createApp } from 'vue';
import { themedPlugin } from '@themed.js/vue';

const app = createApp(App);
app.use(themedPlugin, {
  defaultTheme: 'light',
  ai: { provider: 'openai', apiKey: 'sk-xxx' },
});
```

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
themed.updateThemeCustom('my-theme', {
  brandName: 'Acme Corp',
  tone: 'professional',
  audience: 'enterprise',
});
```

```tsx
// React
const { theme, updateThemeCustom } = useTheme();

function attach() {
  if (theme) updateThemeCustom(theme.id, { brandName: 'Acme', tone: 'friendly' });
}
```

```vue
<!-- Vue -->
<script setup>
const { theme, updateThemeCustom } = useTheme();

function attach(custom) {
  if (theme.value) updateThemeCustom(theme.value.id, custom);
}
</script>
```

### Create a theme with custom data

```typescript
import { createTheme } from '@themed.js/core';

const theme = createTheme({
  id: 'brand',
  name: 'Brand Theme',
  tokens: { /* ... */ },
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

console.log(theme.custom);
// { "brandName": "...", "tone": "...", "audience": "...", ... }
```

`updateThemeCustom()` refreshes React and Vue consumers without switching themes. By default, edits are saved even for inactive themes. When a saved ID matches an app-provided or built-in theme, the current definition keeps its tokens and restores the saved `custom` data.

With automatic saving enabled, `unregister()` also removes the saved copy and clears its selection. Built-in and app-provided definitions are registered again on startup. Set `storage.autoSave: false` for in-memory changes only.

## Theme Export / Import

### Export

```typescript
// Single theme → JSON string
const json = themed.exportTheme('midnight-ocean');

// Multiple themes → bundle JSON ({ version, exportedAt, themes })
const bundle = themed.exportThemes(['light', 'dark', 'midnight-ocean']);

// All registered themes
const all = themed.exportThemes();
```

In the browser you can trigger a file download:

```typescript
const blob = new Blob([themed.exportTheme('midnight-ocean')], { type: 'application/json' });
const url = URL.createObjectURL(blob);
const a = Object.assign(document.createElement('a'), { href: url, download: 'midnight-ocean.json' });
a.click();
URL.revokeObjectURL(url);
```

### Import

```typescript
// Single theme from a JSON string (or file contents)
const theme = themed.importTheme(json);

// Bundle produced by exportThemes(), or a plain JSON array of themes
const themes = themed.importThemes(bundleJson);

// File input example
input.addEventListener('change', async () => {
  const text = await input.files[0].text();
  themed.importThemes(text);
});
```

`importTheme` / `importThemes` validate metadata and nested token groups before registering anything. If any item is invalid, the entire batch is rejected. Applying an imported user or AI theme saves it by default.

---

## Server-Side Rendering (SSR)

CSS injection is a no-op on the server (no `document`). Use the SSR utilities to inject initial styles into the HTML response and prevent a flash of unstyled content (FOUC).

### React — `ThemeScript`

```tsx
// app/layout.tsx (Next.js App Router)
import { ThemeScript, ThemeProvider } from '@themed.js/react';

export default function RootLayout({ children }) {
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

### Vue / Nuxt — `getSSRStyles`

```typescript
// plugins/themed.server.ts
import { getSSRStyles, builtinThemes } from '@themed.js/vue';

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

Light · Dark · Ocean · Forest · Sunset · Midnight · Rose · Cyberpunk

## AI Providers

Omit `model` to use the provider default. Import `defaultAIModels` from `@themed.js/core` to list the defaults, or use `themed.getAIConfig()` to see the resolved provider and model. Explicit model IDs take precedence.

```typescript
// OpenAI
ai: {
  provider: 'openai',
  apiKey: 'sk-xxx',
  model: 'gpt-6-luna', // default; alternatives: gpt-6.1-terra, gpt-6.2-sol, gpt-6.3-astra
}

// Claude
ai: {
  provider: 'claude',
  apiKey: 'sk-xxx',
  model: 'claude-sonnet-5-5', // default; alternatives: claude-haiku-5-5, claude-opus-5-5, claude-fable-5-2
}

// Google Gemini
ai: {
  provider: 'gemini',
  apiKey: 'xxx', // from Google AI Studio
  model: 'gemini-4-hydrogen', // default; alternatives: gemini-4-neon, gemini-4-carbon
}

// Groq
ai: {
  provider: 'groq',
  apiKey: 'gsk_xxx', // from console.groq.com
  model: 'openai/gpt-oss-120b', // default; alternative: openai/gpt-oss-20b
}

// Moonshot/Kimi
ai: {
  provider: 'moonshot',
  apiKey: 'xxx', // from platform.kimi.ai
  model: 'kimi-k3.1-pro', // default; alternatives: kimi-k3.1-pro-highspeed, kimi-k3
  baseURL: 'https://api.moonshot.cn/v1', // optional: use .cn for China
}

// DeepSeek
ai: {
  provider: 'deepseek',
  apiKey: 'xxx', // from platform.deepseek.com
  model: 'deepseek-flash', // default; alternative: deepseek-v4-pro
}

// Custom endpoint
ai: {
  provider: 'custom',
  endpoint: 'https://your-api.com/generate',
  apiKey: 'xxx', // optional
}

// Chrome extension proxy — no API key in the page (see below)
ai: {
  provider: 'extension',
}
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

```typescript
const themed = createThemed(options);

// Lifecycle
await themed.init();
themed.destroy();

// Theme management
themed.register(theme);               // Register a theme
themed.registerMany([...themes]);     // Register multiple themes
themed.unregister(themeId);          // Remove a theme → returns boolean (false if not found)
themed.apply(themeId);               // Apply a theme by ID
themed.getActive();                  // Get the currently active Theme
themed.get(themeId);                 // Get a theme by ID
themed.getAll();                     // Get all registered themes
themed.has(themeId);                 // Check if a theme is registered

// Custom structured data
themed.updateThemeCustom(themeId, custom);  // Set custom data on a theme
// React and Vue refresh automatically; no need to reapply the theme.

// AI generation
await themed.generate(prompt, options?);   // Generate a theme from a text prompt
// options.customSchema  — natural language or JSON skeleton for custom data to co-generate
// options.autoApply    — auto-apply after generation (default: true)
// options.autoSave     — auto-save to storage after generation (default: true)
// options.baseTheme    — adjust an existing theme instead of generating from scratch

// Export / Import
themed.exportTheme(themeId)           // → JSON string (single theme)
themed.exportThemes(themeIds?)        // → JSON string ({ version, exportedAt, themes })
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
themed.on('storage:saved',      ({ key }) => {});
themed.on('storage:loaded',     ({ key, value }) => {});
themed.off(event, handler);
```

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
   - Generate a theme or pick a preset on the landing page, then open the [React](https://starit.github.io/themed.js/react/), [Vue](https://starit.github.io/themed.js/vue/), or [Vanilla](https://starit.github.io/themed.js/vanilla/) demo to inspect the design tokens. On Pages, the demos share your theme selection through local storage.

Use **AI Config** on the landing page to connect a provider or the Chrome extension. Enter a description and click **Generate with AI** to apply the result immediately. API keys are not embedded in the Pages build.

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

MIT
