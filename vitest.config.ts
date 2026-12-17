import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@themed.js/core': resolve(__dirname, 'packages/core/src/index.ts'),
      '@themed.js/react': resolve(__dirname, 'packages/react/src/index.ts'),
      '@themed.js/vue': resolve(__dirname, 'packages/vue/src/index.ts'),
    },
  },
  test: {
    include: ['packages/*/src/**/*.test.ts', 'examples/*/test/**/*.test.ts'],
    environment: 'happy-dom',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: ['packages/*/src/**/*.{ts,tsx}'],
      exclude: ['**/*.test.ts', '**/src/types/**', '**/src/themes/index.ts'],
    },
  },
});
