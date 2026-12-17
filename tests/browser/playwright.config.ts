import { defineConfig } from '@playwright/test';

const baseline = Boolean(process.env.THEMED_TEST_REF);
const port = baseline ? 4179 : 4178;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: '.',
  outputDir: `../../node_modules/.cache/themed-browser/${baseline ? 'baseline' : 'current'}`,
  reporter: 'list',
  fullyParallel: true,
  workers: 3,
  use: { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL },
  webServer: {
    command: `vite --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
  },
});
