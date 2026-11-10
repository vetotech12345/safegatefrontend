import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from './client';
import type { Page } from './types';
import { useToast } from '../components/ui';

type Filters = Record<string, string | number | boolean | undefined>;

/** Paged list query; resets to page 0 when filters change. */
export function usePaged<T>(key: string, path: string, filters: Filters = {}, size = 15) {
  const [page, setPage] = useState(0);
  const [lastFilters, setLastFilters] = useState(JSON.stringify(filters));
  const f = JSON.stringify(filters);
  if (f !== lastFilters) {
    setLastFilters(f);
    setPage(0);
  }
  const query = useQuery({
    queryKey: [key, filters, page, size],
    queryFn: () => http.get<Page<T>>(path, { ...filters, page, size }),
    placeholderData: keepPreviousData,
  });
  return { query, setPage };
}

/** Mutation that refreshes the listed query keys + dashboard and shows a toast. */
export function useAction<V, R = unknown>(fn: (v: V) => Promise<R>, opts: { invalidate: string[]; success?: string | ((r: R) => string) }) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      for (const k of [...opts.invalidate, 'dashboard', 'audit']) qc.invalidateQueries({ queryKey: [k] });
      if (opts.success) toast(typeof opts.success === 'function' ? opts.success(r) : opts.success);
    },
    onError: (e) => toast(e instanceof Error ? e.message : 'Action failed', 'critical'),
  });
}
