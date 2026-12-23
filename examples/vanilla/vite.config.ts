import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  build: {
    rollupOptions: {
      input: ['index.html', 'demos.html'],
    },
  },
  server: {
    port: 3000,
  },
});
