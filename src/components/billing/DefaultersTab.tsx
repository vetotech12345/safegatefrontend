import { useState } from 'react';
import { BUCKET_LABELS, useDefaulters } from '../../api/billing';
import { AGEING_BUCKETS, type DefaulterRow } from '../../api/types/billing';
import { useAuth } from '../../auth/AuthContext';
import { fmtDate } from '../../format';
import { slicePage } from '../../utils/clientPage';
import { csvFilename, downloadCsv, type Cell } from '../../utils/csv';
import { fmtMoney } from '../../utils/money';
import { can } from '../../utils/permissions';
import { Button, DataTable, EmptyState, ErrorState, Pagination, Spinner, StatTile, useToast, type Column } from '../ui';

type Row = DefaulterRow & { id: string };

const COLUMNS: Column<Row>[] = [
  { key: 'flat', header: 'Flat', render: (r) => <strong>{r.flat.label}</strong> },
  { key: 'bills', header: 'Overdue bills', className: 'num', render: (r) => r.bills },
  { key: 'oldest', header: 'Oldest due', render: (r) => <div>{fmtDate(r.oldestDueDate)}<div className="small tone-text-critical">{r.maxOverdueDays} days</div></div> },
  ...AGEING_BUCKETS.map((b): Column<Row> => ({ key: b, header: BUCKET_LABELS[b], className: 'num', render: (r) => fmtMoney(r.ageing[b]) })),
  { key: 'outstanding', header: 'Outstanding', className: 'num', render: (r) => <strong>{fmtMoney(r.outstanding)}</strong> },
];

export const DEFAULTERS_CSV_HEADER = ['Flat', 'Overdue bills', 'Oldest due date', 'Days overdue', ...AGEING_BUCKETS.map((b) => BUCKET_LABELS[b]), 'Outstanding', 'Currency'];
/** Amounts as plain decimals (no symbol) so spreadsheets can total them. */
export const defaulterCsvRow = (r: DefaulterRow): Cell[] => [
  r.flat.label, r.bills, r.oldestDueDate, r.maxOverdueDays, ...AGEING_BUCKETS.map((b) => r.ageing[b].amount), r.outstanding.amount, r.outstanding.currency,
];

/** Flats with overdue maintenance, aged by how long each bill is past due. */
export function DefaultersTab() {
  const { user } = useAuth();
  const toast = useToast();
  const report = useDefaulters();
  const [page, setPage] = useState(0);
  if (report.isLoading) return <Spinner />;
  if (!report.data) return <ErrorState error={report.error} onRetry={() => report.refetch()} />;
  const r = report.data;
  const rows: Row[] = r.rows.map((x) => ({ ...x, id: x.flat.id }));
  const shown = slicePage(rows, page, 20);

  const exportCsv = () => {
    const name = csvFilename('maintenance-defaulters', r.asOf);
    downloadCsv(name, DEFAULTERS_CSV_HEADER, r.rows.map(defaulterCsvRow));
    toast(`Exported ${r.rows.length} flats to ${name}`);
  };

  return (
    <div className="card-body stack">
      <div className="stats">
        {r.buckets.map((b) => (
          <StatTile key={b.bucket} icon="clock" label={`Overdue ${BUCKET_LABELS[b.bucket]}`} value={fmtMoney(b.amount)} hint={`${b.flats} flats`}
            tone={b.bucket === 'D90_PLUS' || b.bucket === 'D61_90' ? 'critical' : 'warning'} />
        ))}
        <StatTile icon="wallet" label="Total overdue" value={fmtMoney(r.total)} hint={`${r.rows.length} flats · as of ${fmtDate(r.asOf)}`} tone="critical" />
      </div>
      <div className="row between">
        <p className="muted small">Each bill counts in the bucket for its own days past due. Amounts come from the server.</p>
        {can(user, 'billing.export') && <Button icon="download" disabled={!rows.length} onClick={exportCsv}>Export CSV</Button>}
      </div>
      <DataTable columns={COLUMNS} rows={shown.content} empty={<EmptyState icon="check" title="No overdue maintenance">Every bill past its due date is paid.</EmptyState>} />
      <Pagination page={shown} onPage={setPage} />
    </div>
  );
}
