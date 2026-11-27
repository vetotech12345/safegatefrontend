import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// Happy-path tests go through the mock API, which adds 120–300 ms of latency per request. The default 1 s wait is
// too tight when the machine is busy, so allow more before a findBy/waitFor gives up.
configure({ asyncUtilTimeout: 5000 });

// The app lazy-loads the mock API on its first request. Load it (and build its seed data) once here so the first
// test's request isn't slower than Testing Library's default wait.
await import('../mock/mockApi');

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});
