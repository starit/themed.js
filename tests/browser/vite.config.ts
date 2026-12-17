import { execFileSync } from 'node:child_process';
import { relative, resolve } from 'node:path';
import { defineConfig } from 'vite';

const root = resolve(__dirname, '../..');
const revision = process.env.THEMED_TEST_REF;

export default defineConfig({
  resolve: {
    alias: {
      '@themed.js/core': resolve(root, 'packages/core/src/index.ts'),
      '@themed.js/react': resolve(root, 'packages/react/src/index.ts'),
      '@themed.js/vue': resolve(root, 'packages/vue/src/index.ts'),
      react: resolve(root, 'examples/react/node_modules/react'),
      'react-dom': resolve(root, 'examples/react/node_modules/react-dom'),
      vue: resolve(root, 'examples/vue/node_modules/vue/dist/vue.runtime.esm-bundler.js'),
    },
  },
  esbuild: { jsx: 'automatic' },
  // Keep fixtures and framework versions identical when replaying a pre-fix commit.
  plugins: revision
    ? [
        {
          name: 'themed-test-revision',
          enforce: 'pre',
          load(id) {
            const file = relative(root, id).replaceAll('\\', '/');
            if (!/^packages\/(core|react|vue)\/src\/.+\.tsx?$/.test(file)) return;
            return execFileSync('git', ['show', `${revision}:${file}`], {
              cwd: root,
              encoding: 'utf8',
            });
          },
        },
      ]
    : [],
});
