import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

export default mergeConfig(viteConfig, defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    testTimeout: 20_000,
    // Default isolation on purpose: Vitest 3 builds a jsdom per test file even with `isolate: false`, and sharing the
    // module cache across files leaves Testing Library's `screen` bound to the first file's document (and the
    // in-browser mock API's state shared between files).
    // Page tests always run against the in-browser mock API, whatever .env says.
    env: { VITE_USE_MOCK: 'true' },
  },
}));
