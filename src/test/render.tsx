import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { http } from '../api/client';
import { ApiError } from '../api/errors';
import { createQueryClient } from '../api/queryClient';
import type { Page } from '../api/types';
import { ToastProvider } from '../components/ui';

/** Demo-mode society admin (see README). The mock API accepts `mock.<mobile>` as an access token. */
export function signInAsAdmin() {
  localStorage.setItem('safegate.accessToken', 'mock.9876500100');
}

/** Renders a page with the app's providers and query defaults (retries without the back-off delay). */
export function renderPage(ui: ReactElement, route = '/') {
  const client = createQueryClient({ retryDelay: 0 });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        <ToastProvider>{ui}</ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

export function pageOf<T>(content: T[]): Page<T> {
  return {
    content, number: 0, size: 20, totalElements: content.length, totalPages: 1, first: true, last: true,
    numberOfElements: content.length, empty: content.length === 0,
  };
}

/** Spy on every GET, bypassing the mock API. Chain mockResolvedValue / mockRejectedValue / mockReturnValue. */
export const spyGet = () => vi.spyOn(http, 'get');

export const pending = () => new Promise<never>(() => {});
export const serverError = new ApiError(500, { code: 'INTERNAL_ERROR', message: 'The server had a problem.' });
export const accessDenied = new ApiError(403, { code: 'ACCESS_DENIED', message: 'You do not have permission to do this.' });
