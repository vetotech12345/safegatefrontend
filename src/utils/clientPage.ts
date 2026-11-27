import type { Page } from '../api/types';

/**
 * One page of rows already in the browser, in the server's Page shape so the shared Pagination component can show
 * it. A page number past the end clamps to the last page (e.g. after a filter shrinks the list).
 */
export function slicePage<T>(rows: T[], number: number, size: number): Page<T> {
  const totalPages = Math.max(1, Math.ceil(rows.length / size));
  const n = Math.min(Math.max(0, number), totalPages - 1);
  const content = rows.slice(n * size, n * size + size);
  return {
    content, number: n, size, totalElements: rows.length, totalPages, first: n === 0, last: n >= totalPages - 1,
    numberOfElements: content.length, empty: content.length === 0,
  };
}
