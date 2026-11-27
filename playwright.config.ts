import { defineConfig } from '@playwright/test';

// End-to-end tests run against an already running app (npm run dev). Live tests (tag @live) need the real backend:
// start it, set VITE_USE_MOCK=false in .env, start the app, then `npm run e2e -- --grep @live`.
// Browsers are not installed by default: run `npx playwright install chromium` once before the first run.
export default defineConfig({
  testDir: './e2e',
  use: { baseURL: 'http://localhost:5173' },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
