import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  PAYMENT_METHOD_LABELS, downloadCsv, endOfDayIso, fetchAllPages, fmtMoney, fmtPlate, isZeroMoney, startOfDayIso, useParkingPaged, useParkingQuery,
} from '../api/parkingApi';
import type { Page, ParkingPayment, ParkingSession, PaymentStatus, RevenueReport } from '../api/types';
import { ParkingStatusBadge } from '../components/parking/ParkingStatusBadge';
import { ManualPaymentModal, ParkingPaymentDrawer } from '../components/parking/PaymentWidgets';
import {
  Button, Card, EmptyState, Field, Input, Modal, PageHeader, PagedTable, SearchInput, Select, Spinner, StatTile, Tabs, Tag, errorMessage, useToast, type Column,
} from '../components/ui';
import { daysAgo, fmtDateTime, humanize, isoDate } from '../format';

const STATUSES: { value: PaymentStatus | ''; label: string }[] = [
  { value: '', label: 'All' }, { value: 'PENDING', label: 'Pending' }, { value: 'PAID', label: 'Confirmed' }, { value: 'FAILED', label: 'Failed' },
  { value: 'REFUNDED', label: 'Refunded' }, { value: 'WAIVED', label: 'Waived' },
];

/** Parking payments, receipts and their history. Revenue counts confirmed payments only (net of refunds). */
export function ParkingPaymentsPage() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const status = (params.get('status') ?? '') as PaymentStatus | '';
  const [purpose, setPurpose] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [exporting, setExporting] = useState(false);
  // Read the clock once when the page opens, not on every render.
  const [monthStart] = useState(() => {
    const now = new Date();
    return isoDate(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const revenue = useParkingQuery<RevenueReport>(['reports', 'revenue', monthStart], '/parking/reports/revenue', { from: monthStart, to: daysAgo(0) });
  const filters = { status: status || undefined, purpose: purpose || undefined, from: from ? startOfDayIso(from) : undefined, to: to ? endOfDayIso(to) : undefined };
  const { query, setPage } = useParkingPaged<ParkingPayment>('payments', '/parking/payments', filters, 20);

  async function exportCsv() {
    setExporting(true);
    try {
      const { rows, total, truncated } = await fetchAllPages<ParkingPayment>('/parking/payments', filters);
      downloadCsv(`parking-payments-${isoDate(new Date())}.csv`,
        ['Payment ID', 'Status', 'Amount', 'Currency', 'Method', 'For', 'Description', 'Vehicle', 'Reference', 'Receipt', 'Created', 'Paid at', 'Recorded by', 'Confirmed by', 'Reason'],
        rows.map((p) => [p.id, p.status, p.amount.amount, p.amount.currency, p.method ?? '', p.purpose, p.description ?? '', p.vehicleNumber ?? '', p.reference ?? '',
          p.receipt?.receiptNumber ?? '', p.createdAt, p.paidAt ?? '', p.recordedBy ?? '', p.confirmedBy ?? '', p.statusReason ?? '']));
      toast(truncated ? `Exported the latest ${rows.length} of ${total} payments. Narrow the dates to export the rest.` : `Exported ${rows.length} payments`);
    } catch (e) {
      toast(errorMessage(e), 'critical');
    } finally {
      setExporting(false);
    }
  }

  const columns: Column<ParkingPayment>[] = [
    { key: 'id', header: 'Payment', render: (p) => <div><code>{p.id.slice(0, 8)}</code>{p.receipt && <div className="muted small">{p.receipt.receiptNumber}</div>}</div> },
    { key: 'v', header: 'Vehicle', render: (p) => <span className="plate">{fmtPlate(p.vehicleNumber)}</span> },
    { key: 'd', header: 'For', render: (p) => <div>{p.description ?? '—'}<div><Tag>{p.purpose === 'PERMIT' ? 'Permit' : 'Parking session'}</Tag></div></div> },
    { key: 'a', header: 'Amount', className: 'right', render: (p) => <strong>{fmtMoney(p.amount)}</strong> },
    { key: 'm', header: 'Method', render: (p) => (p.method ? PAYMENT_METHOD_LABELS[p.method] : '—') },
    { key: 's', header: 'Status', render: (p) => <div><ParkingStatusBadge status={p.status} label={p.status === 'PAID' ? 'Confirmed' : undefined} />{p.statusReason && <div className="muted small">{p.statusReason}</div>}</div> },
    { key: 'r', header: 'Reference', render: (p) => <span className="small">{p.reference ?? '—'}</span> },
    { key: 't', header: 'Date', render: (p) => fmtDateTime(p.paidAt ?? p.createdAt) },
  ];
  const r = revenue.data;
  return (
    <>
      <PageHeader title="Payments & receipts" subtitle="Cash, UPI, bank transfer and card-terminal payments recorded at the gate or the society office. Card details are never stored."
        actions={<>
          <Button icon="download" loading={exporting} onClick={exportCsv}>Export CSV</Button>
          <Button variant="primary" icon="wallet" onClick={() => setRecording(true)}>Record payment</Button>
        </>} />
      <div className="stats">
        <StatTile icon="receipt" label="Collected this month" value={r ? fmtMoney(r.collected) : '—'} hint={r ? `${r.collectedCount} confirmed payments` : undefined} tone="good" />
        <StatTile icon="refresh" label="Refunded this month" value={r ? fmtMoney(r.refunded) : '—'} hint={r ? `Net ${fmtMoney(r.net)}` : undefined} />
        <StatTile icon="tag" label="Waived this month" value={r ? fmtMoney(r.waived) : '—'} hint="Adjustments, not revenue" />
        <StatTile icon="clock" label="Pending" value={r ? r.pendingCount : '—'} hint={r ? fmtMoney(r.pendingAmount) : undefined} tone={r?.pendingCount ? 'warning' : 'good'}
          onClick={() => setParams({ status: 'PENDING' })} />
      </div>
      <Card pad={false}>
        <div className="toolbar">
          <Tabs value={status} onChange={(v) => setParams(v ? { status: v } : {})} options={STATUSES} />
          <div className="row gap-s wrap grow-end">
            <Select value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Sessions and permits" options={[{ value: 'SESSION', label: 'Parking sessions' }, { value: 'PERMIT', label: 'Permits' }]} aria-label="Payment for" />
            <Field label="From"><Input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="To"><Input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></Field>
          </div>
        </div>
        <PagedTable query={query} columns={columns} onPage={setPage} onRowClick={(p) => setOpenId(p.id)}
          empty={<EmptyState icon="receipt" title="No payments here">{status === 'PENDING' ? 'Nothing is waiting for confirmation.' : undefined}</EmptyState>} />
      </Card>
      <p className="muted small">Date filters use the payment's creation time. Online payments are not available: no payment provider is connected, so nothing is ever marked paid without a recorded cash, UPI, bank or card-terminal payment.</p>
      {openId && <ParkingPaymentDrawer id={openId} onClose={() => setOpenId(null)} />}
      {recording && <RecordPaymentFinder onClose={() => setRecording(false)} />}
    </>
  );
}

/** Find a paid session that still owes money, then record the office payment against it. */
function RecordPaymentFinder({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const [chosen, setChosen] = useState<ParkingSession | null>(null);
  const term = q.trim();
  const sessions = useParkingQuery<Page<ParkingSession>>(['sessions', 'owing', term], '/parking/sessions', { scope: 'HISTORY', paid: true, q: term || undefined, size: 20 });
  if (chosen) return <ManualPaymentModal sessionId={chosen.id} label={`Parking ${fmtPlate(chosen.vehicleNumber)}${chosen.slot ? ` · ${chosen.slot.number}` : ''}`} due={chosen.charges?.outstanding} onClose={onClose} />;
  const owing = (sessions.data?.content ?? []).filter((s) => s.charges && !isZeroMoney(s.charges.outstanding));
  return (
    <Modal title="Record payment" onClose={onClose} footer={<Button onClick={onClose}>Close</Button>}>
      <p className="modal-intro muted">Pick the paid parking session the payment is for. Monthly permits awaiting payment already have a pending payment: confirm it from the Pending tab instead.</p>
      <SearchInput value={q} onChange={setQ} placeholder="Vehicle number" />
      {sessions.isLoading ? <Spinner /> : owing.length ? (
        <ul className="list bordered top-gap">
          {owing.map((s) => (
            <li key={s.id} className="clickable" onClick={() => setChosen(s)}>
              <div><strong className="plate">{fmtPlate(s.vehicleNumber)}</strong><div className="muted small">{s.slot?.number ?? 'No slot'} · entered {fmtDateTime(s.entryAt)} · {humanize(s.status)}</div></div>
              <strong>{fmtMoney(s.charges!.outstanding)}</strong>
            </li>
          ))}
        </ul>
      ) : <p className="muted small top-gap">{term ? 'No session with an amount due matches.' : 'No recent paid session has an amount due.'}</p>}
    </Modal>
  );
}
