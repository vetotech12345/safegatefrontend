import { defineConfig } from '@playwright/test';

// Node provides `process` when Playwright loads this file; declared here instead of adding @types/node.
declare const process: { env: Record<string, string | undefined> };

// Two ways to run end-to-end tests:
// - Default (`npm run e2e`): Playwright starts the app in demo mode (in-browser API) on port 5174 and drives the
//   locally installed Google Chrome, so no browser download is needed. @live tests are skipped.
// - Live (`E2E_LIVE=1 npm run e2e -- --grep @live`): against an app you started yourself on port 5173 with
//   VITE_USE_MOCK=false and the backend running.
const live = process.env.E2E_LIVE === '1';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  use: { baseURL: live ? 'http://localhost:5173' : 'http://localhost:5174', channel: 'chrome', trace: 'retain-on-failure' },
  projects: [{ name: 'chrome' }],
  webServer: live ? undefined : {
    command: 'npx vite --port 5174 --strictPort',
    url: 'http://localhost:5174',
    env: { VITE_USE_MOCK: 'true' },
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
