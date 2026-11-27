import { useState } from 'react';
import { NO_FILTERS, type PassFilters } from '../../api/passes';
import { useAuth } from '../../auth/AuthContext';
import { isoDate } from '../../format';
import { slicePage } from '../../utils/clientPage';
import { csvFilename, downloadCsv, type Cell } from '../../utils/csv';
import { can } from '../../utils/permissions';
import { FlatPicker } from '../FlatPicker';
import { Button, DataTable, EmptyState, ErrorState, Field, Input, Pagination, Select, Spinner, useToast, type Column } from '../ui';

const PAGE_SIZE = 20;

export interface PassLogProps<T extends { id: string }> {
  query: { rows?: T[]; isLoading: boolean; error: unknown; truncated: boolean; refetch: () => void };
  filter: (rows: T[], f: PassFilters) => T[];
  columns: Column<T>[];
  statusOptions: { value: string; label: string }[];
  /** Pass type filter; omitted where the contract has no type (kid passes). */
  purposeOptions?: { value: string; label: string }[];
  csv: { what: string; header: string[]; row: (r: T) => Cell[] };
  noun: string;
}

/** Read-only pass log: filters, browser-side paging and CSV export of the whole filtered set. */
export function PassLog<T extends { id: string }>({ query, filter, columns, statusOptions, purposeOptions, csv, noun }: PassLogProps<T>) {
  const { user } = useAuth();
  const toast = useToast();
  const [filters, setFilters] = useState<PassFilters>(NO_FILTERS);
  const [page, setPage] = useState(0);
  const update = (patch: Partial<PassFilters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(0);
  };
  const filtered = query.rows ? filter(query.rows, filters) : [];
  const shown = slicePage(filtered, page, PAGE_SIZE);
  const filtering = Object.values(filters).some(Boolean);

  const exportCsv = () => {
    const name = csvFilename(csv.what, isoDate(new Date()), filters.from, filters.to);
    downloadCsv(name, csv.header, filtered.map(csv.row));
    toast(`Exported ${filtered.length} ${noun} to ${name}`);
  };

  return (
    <>
      <div className="pass-filters">
        <Field label="From"><Input type="date" aria-label="From date" value={filters.from} max={filters.to || undefined} onChange={(e) => update({ from: e.target.value })} /></Field>
        <Field label="To"><Input type="date" aria-label="To date" value={filters.to} min={filters.from || undefined} onChange={(e) => update({ to: e.target.value })} /></Field>
        <Field label="Flat"><FlatPicker value={filters.flatId} onChange={(flatId) => update({ flatId })} placeholder="All flats" label="Flat" /></Field>
        <Field label="Status"><Select value={filters.status} onChange={(e) => update({ status: e.target.value })} options={statusOptions} placeholder="Any status" aria-label="Status" /></Field>
        {purposeOptions && (
          <Field label="Pass type"><Select value={filters.purpose} onChange={(e) => update({ purpose: e.target.value })} options={purposeOptions} placeholder="Any type" aria-label="Pass type" /></Field>
        )}
        <div className="row gap-xs grow-end">
          {filtering && <Button variant="ghost" onClick={() => update(NO_FILTERS)}>Clear filters</Button>}
          {can(user, 'passes.export') && (
            <Button icon="download" disabled={!filtered.length} onClick={exportCsv}>Export CSV</Button>
          )}
        </div>
      </div>
      {query.isLoading ? <Spinner /> : !query.rows ? <ErrorState error={query.error} onRetry={query.refetch} /> : (
        <>
          <p className="muted small pad">
            {filtering ? `${filtered.length} of ${query.rows.length} ${noun} match` : `${query.rows.length} ${noun}`}.
            {' '}Filtered and paged in your browser: the API lists passes only as current or past{query.truncated ? ' (first 2,000 of each shown)' : ''}.
          </p>
          <DataTable columns={columns} rows={shown.content}
            empty={<EmptyState icon="door" title={filtering ? `No ${noun} match these filters` : `No ${noun} yet`} />} />
          <Pagination page={shown} onPage={setPage} />
        </>
      )}
    </>
  );
}
