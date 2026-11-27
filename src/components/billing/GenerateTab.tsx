import { useState } from 'react';
import { useBillRunPreview, useGenerateBills } from '../../api/billing';
import type { BillPreviewRow } from '../../api/types/billing';
import { useAuth } from '../../auth/AuthContext';
import { fmtDate, fmtMonth, isoMonth } from '../../format';
import { slicePage } from '../../utils/clientPage';
import { fmtMoney } from '../../utils/money';
import { can } from '../../utils/permissions';
import { Button, DataTable, EmptyState, ErrorState, Field, Input, Pagination, Spinner, useConfirm, type Column } from '../ui';

const COLUMNS: Column<BillPreviewRow & { id: string }>[] = [
  { key: 'flat', header: 'Flat', render: (r) => r.flat.label },
  { key: 'area', header: 'Area', className: 'num', render: (r) => `${r.areaSqft} sq ft` },
  { key: 'lines', header: 'Charges', render: (r) => <span className="muted small">{r.lines.map((l) => `${l.label} ${fmtMoney(l.amount)}`).join(' · ')}</span> },
  { key: 'total', header: 'Bill', className: 'num', render: (r) => <strong>{fmtMoney(r.total)}</strong> },
];

/** Preview a month's bills, then create them. Running a month again only adds bills for flats that have none. */
export function GenerateTab() {
  const { user } = useAuth();
  const [month, setMonth] = useState(() => isoMonth(new Date()));
  const [page, setPage] = useState(0);
  const preview = useBillRunPreview(month);
  const generate = useGenerateBills();
  const { confirm, dialog } = useConfirm();
  const p = preview.data;
  const rows = (p?.toCreate ?? []).map((r) => ({ ...r, id: r.flat.id }));
  const shown = slicePage(rows, page, 20);

  const run = async () => {
    if (!p) return;
    const ok = await confirm(`Generate ${p.toCreate.length} bills for ${fmtMonth(p.month)}?`,
      `Total ${fmtMoney(p.total)}, due ${fmtDate(p.dueDate)}. Bills use the rates shown here; later rate changes do not alter them.`,
      { confirm: 'Generate bills' });
    if (ok) generate.mutate(p.month);
  };

  return (
    <div className="card-body stack">
      <div className="row gap-s wrap">
        <Field label="Month"><Input type="month" value={month} onChange={(e) => { setMonth(e.target.value); setPage(0); }} aria-label="Bill month" /></Field>
        {p && can(user, 'billing.generate') && (
          <Button variant="primary" className="grow-end" disabled={!p.toCreate.length} loading={generate.isPending} onClick={() => void run()}>
            Generate {p.toCreate.length} bills
          </Button>
        )}
      </div>
      {preview.isLoading ? <Spinner label="Working out the bills…" /> : !p ? (preview.error ? <ErrorState error={preview.error} onRetry={() => preview.refetch()} /> : null) : (
        <>
          <p className="preview-summary" aria-live="polite">
            {p.toCreate.length
              ? <><strong>{p.toCreate.length} flats</strong> will get a bill for {fmtMonth(p.month)}, due {fmtDate(p.dueDate)}, totalling <strong>{fmtMoney(p.total)}</strong>.</>
              : <>Every flat already has a bill for {fmtMonth(p.month)}. Generating again creates nothing.</>}
            {p.alreadyBilled > 0 && p.toCreate.length > 0 && <> {p.alreadyBilled} flats already billed are left as they are.</>}
          </p>
          {p.withoutArea.length > 0 && (
            <p className="small tone-text-critical">
              {p.withoutArea.length} flats have no area recorded and are skipped: {p.withoutArea.map((f) => f.label).join(', ')}. Set it on Towers &amp; flats.
            </p>
          )}
          {rows.length > 0 && (
            <>
              <DataTable columns={COLUMNS} rows={shown.content} empty={<EmptyState title="Nothing to bill" />} />
              <Pagination page={shown} onPage={setPage} />
            </>
          )}
        </>
      )}
      {dialog}
    </div>
  );
}
