import { QueryClient, type QueryClientConfig } from '@tanstack/react-query';
import { ApiError } from './errors';

/** The app's query defaults. Tests build their client here too, so they exercise the same retry policy. */
export function createQueryClient(overrides: { retryDelay?: number } = {}) {
  const config: QueryClientConfig = {
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        refetchOnWindowFocus: true,
        // Don't retry client errors (validation, not found, forbidden).
        retry: (count, e) => !(e instanceof ApiError && e.status >= 400 && e.status < 500) && count < 2,
        ...(overrides.retryDelay !== undefined ? { retryDelay: overrides.retryDelay } : {}),
      },
    },
  };
  return new QueryClient(config);
}
