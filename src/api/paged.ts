import { useState } from 'react';
import { useQuery, type QueryKey } from '@tanstack/react-query';
import { http } from './client';
import type { Page } from './types';

type Filters = Record<string, string | number | boolean | undefined>;

/**
 * Server-paged list under a society-scoped key (from queryKeys). Like usePaged / useParkingPaged it returns to page 0
 * when the filters change, adjusting state during render rather than in an effect. Previous rows stay visible while
 * the next page loads, but only for the same `baseKey` (so another society's rows never flash).
 */
export function useScopedPaged<T>(baseKey: QueryKey, path: string, filters: Filters = {}, size = 20) {
  const [page, setPage] = useState(0);
  const signature = JSON.stringify([baseKey, filters]);
  const [last, setLast] = useState(signature);
  if (signature !== last) {
    setLast(signature);
    setPage(0);
  }
  const query = useQuery({
    queryKey: [...baseKey, filters, page, size],
    queryFn: () => http.get<Page<T>>(path, { ...filters, page, size }),
    placeholderData: (prev, prevQuery) => (JSON.stringify(prevQuery?.queryKey.slice(0, baseKey.length)) === JSON.stringify(baseKey) ? prev : undefined),
  });
  return { query, setPage };
}
