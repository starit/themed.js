# @themed.js/core

## 0.2.2

### Patch Changes

- 224bfe5: Refresh the default OpenAI, Claude, Gemini, Kimi and DeepSeek models. Expose `defaultAIModels` and report the effective model through `getAIConfig()` when no override is set.
- f2cdd78: Validate theme imports before registration, persist custom edits and removals when auto-save is enabled, and synchronize React and Vue consumers after registry changes. Improve normal-text contrast in built-in and AI-generated themes.

## 0.2.1

### Patch Changes

- 0a0c0ce: Update default AI model IDs to current official production models (OpenAI GPT-5.6 Luna, Claude Sonnet 5, Gemini 3.6 Flash, Groq GPT-OSS 120B, Kimi K3, DeepSeek V4 Flash).

## 0.2.0

### Minor Changes

- feat: sync dev process
