import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useToast } from '../components/ui';

interface Rollback<T> { snapshot: [QueryKey, T | undefined][] }

/**
 * Mutation with an optimistic cache update. `update` is applied at once to every cached query under `queryKey` (a
 * prefix, e.g. both scopes of a list); if the server refuses, each query is restored and the error is toasted. The
 * `invalidate` keys (plus the audit log) are always re-read afterwards so the screen ends on the server's state.
 */
export function useOptimisticMutation<T, V, R>(opts: {
  queryKey: QueryKey;
  send: (v: V) => Promise<R>;
  update: (data: T, v: V) => T;
  success: (r: R, v: V) => string;
  invalidate: QueryKey[];
}) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation<R, Error, V, Rollback<T>>({
    mutationFn: opts.send,
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: opts.queryKey });
      const snapshot = qc.getQueriesData<T>({ queryKey: opts.queryKey });
      qc.setQueriesData<T>({ queryKey: opts.queryKey }, (data) => (data === undefined ? data : opts.update(data, v)));
      return { snapshot };
    },
    onError: (e, _v, rollback) => {
      for (const [key, data] of rollback?.snapshot ?? []) qc.setQueryData(key, data);
      toast(e.message, 'critical');
    },
    onSuccess: (r, v) => toast(opts.success(r, v)),
    onSettled: () => {
      for (const key of opts.invalidate) void qc.invalidateQueries({ queryKey: key });
      void qc.invalidateQueries({ queryKey: ['audit'] });
    },
  });
}
