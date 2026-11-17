import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BILLING_LABELS, CATEGORY_LABELS, LIVE_REFRESH_MS, VEHICLE_TYPE_LABELS, endOfDayIso, fmtElapsed, fmtMoney, fmtPlate, isZeroMoney, startOfDayIso,
  useParkingConfig, useParkingPaged, useParkingQuery, useUrlTab,
} from '../api/parkingApi';
import type { GuardParkingDashboard, Page, ParkingOverview, ParkingPayment, ParkingPermit, ParkingSession, PermitStatus } from '../api/types';
import { ParkingSessionDrawer } from '../components/parking/ParkingSessionDrawer';
import { ParkingStatusBadge, SessionStatusBadge } from '../components/parking/ParkingStatusBadge';
import { ConfirmPaymentModal, ManualPaymentModal, ParkingPaymentDrawer } from '../components/parking/PaymentWidgets';
import { period } from '../components/parking/RequestWidgets';
import { Button, Card, EmptyState, Field, Input, Modal, PageHeader, PagedTable, SearchInput, Spinner, StatTile, Tabs, Tag, type Column } from '../components/ui';
import { daysAgo, fmtDateTime, fmtRelative } from '../format';

type Tab = 'active' | 'overstay' | 'history' | 'outstanding' | 'permits';

/** Paid sessions (hourly / daily), monthly paid permits and what is still owed. Every amount is computed by the server. */
export function PaidParkingPage() {
  const nav = useNavigate();
  const config = useParkingConfig();
  const [tab, setTab] = useUrlTab<Tab>(['active', 'overstay', 'history', 'outstanding', 'permits'], 'active');
  const live = { refetchInterval: LIVE_REFRESH_MS };
  const overview = useParkingQuery<ParkingOverview>(['reports', 'overview'], '/parking/reports/overview', undefined, live);
  const dash = useParkingQuery<GuardParkingDashboard>(['guard-dashboard'], '/guards/parking/dashboard', undefined, live);
  const over = useParkingQuery<Page<ParkingSession>>(['sessions', 'count', 'PAID', 'OVERSTAY'], '/parking/sessions', { scope: 'OVERSTAY', paid: true, size: 1 }, live);
  const permits = useParkingQuery<Page<ParkingPermit>>(['permits', 'count', 'PAID_MONTHLY'], '/parking/permits', { type: 'PAID_MONTHLY', status: 'ACTIVE', size: 1 });
  const o = overview.data;
  return (
    <>
      <PageHeader title="Paid parking" subtitle="Hourly and daily pay-and-park sessions, monthly paid permits and outstanding charges. Charges are calculated by the server; this page never sets an amount."
        actions={<Button icon="tag" onClick={() => nav('/parking/rates')}>Rates</Button>} />
      {config.data && !config.data.paidParkingEnabled && <div className="inline-note card">Paid parking is switched off for this society: guards can't start paid sessions. Earlier records stay visible. Turn it on in Parking overview → Settings.</div>}
      <div className="stats">
        <StatTile icon="car" label="Active paid sessions" value={dash.data?.activePaidSessions ?? '—'} onClick={() => setTab('active')} />
        <StatTile icon="clock" label="Overstaying" value={over.data?.totalElements ?? '—'} tone={over.data?.totalElements ? 'critical' : 'good'} onClick={() => setTab('overstay')} />
        <StatTile icon="wallet" label="Pending payments" value={o?.pendingPayments ?? '—'} hint={o ? fmtMoney(o.pendingAmount) : undefined} tone={o?.pendingPayments ? 'warning' : 'good'} onClick={() => setTab('outstanding')} />
        <StatTile icon="receipt" label="Confirmed today" value={o ? fmtMoney(o.revenueToday) : '—'} hint={o ? `${fmtMoney(o.revenueThisMonth)} this month (net of refunds)` : undefined} onClick={() => nav('/parking/payments')} />
      </div>
      <Card pad={false}>
        <div className="toolbar">
          <Tabs value={tab} onChange={setTab} options={[
            { value: 'active', label: 'Active', count: dash.data?.activePaidSessions }, { value: 'overstay', label: 'Overstay', count: over.data?.totalElements },
            { value: 'history', label: 'Completed & history' }, { value: 'outstanding', label: 'Pending payments', count: o?.pendingPayments },
            { value: 'permits', label: 'Monthly permits', count: permits.data?.totalElements },
          ]} />
        </div>
        {tab === 'outstanding' ? <PendingPayments /> : tab === 'permits' ? <MonthlyPermits /> : <PaidSessions key={tab} scope={tab === 'active' ? 'ACTIVE' : tab === 'overstay' ? 'OVERSTAY' : 'HISTORY'} />}
      </Card>
    </>
  );
}

function PaidSessions({ scope }: { scope: 'ACTIVE' | 'OVERSTAY' | 'HISTORY' }) {
  const [q, setQ] = useState('');
  const [from, setFrom] = useState(daysAgo(29));
  const [to, setTo] = useState(daysAgo(0));
  const [openId, setOpenId] = useState<string | null>(null);
  const history = scope === 'HISTORY';
  const { query, setPage } = useParkingPaged<ParkingSession>('sessions', '/parking/sessions', {
    scope, paid: true, q: q || undefined, from: history && from ? startOfDayIso(from) : undefined, to: history && to ? endOfDayIso(to) : undefined,
  }, 15, { refetchInterval: history ? undefined : LIVE_REFRESH_MS });
  const columns: Column<ParkingSession>[] = [
    { key: 'v', header: 'Vehicle', render: (s) => <div><strong className="plate">{fmtPlate(s.vehicleNumber)}</strong><div className="muted small">{VEHICLE_TYPE_LABELS[s.vehicleType]} · {CATEGORY_LABELS[s.category]}</div></div> },
    { key: 'sl', header: 'Area / slot', render: (s) => s.slot ? <div>{s.slot.number}<div className="muted small">{s.slot.area.name}</div></div> : '—' },
    { key: 'stay', header: 'Stay', render: (s) => (
      <div className="small"><span className="nowrap">{fmtDateTime(s.entryAt)}</span>{s.exitAt && <> → <span className="nowrap">{fmtDateTime(s.exitAt)}</span></>}
        <div className="muted">{fmtElapsed(s.entryAt, s.exitAt)}{s.exitAt ? '' : ' so far'}</div>
      </div>) },
    { key: 'r', header: 'Rate plan', render: (s) => s.charges?.rate ? <div className="small">{s.charges.rate.name}<div className="muted">{BILLING_LABELS[s.charges.rate.billingUnit]} · {fmtMoney(s.charges.rate.amount)}</div></div> : '—' },
    { key: 'f', header: history ? 'Charge' : 'Charge so far', className: 'right', render: (s) => (
      <div><strong className="nowrap">{fmtMoney(s.charges?.final ?? s.charges?.estimated)}</strong>
        {s.charges && !isZeroMoney(s.charges.outstanding) && <div className="small text-warning nowrap">{fmtMoney(s.charges.outstanding)} due</div>}
      </div>) },
    { key: 's', header: 'Status', render: (s) => (
      <div className="badge-stack"><SessionStatusBadge status={s.status} />{s.charges && <ParkingStatusBadge status={s.charges.paymentStatus} />}</div>) },
  ];
  return (
    <>
      <div className="toolbar">
        {history ? <div className="row gap-s wrap">
          <Field label="Entered from"><Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="to"><Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></Field>
        </div> : <span className="muted small">Fees of running sessions are the server's figure at the time of loading; open a session for the current fee.</span>}
        <SearchInput value={q} onChange={setQ} placeholder="Vehicle number" />
      </div>
      <PagedTable query={query} columns={columns} onPage={setPage} onRowClick={(s) => setOpenId(s.id)}
        empty={<EmptyState icon="car" title={scope === 'ACTIVE' ? 'No paid sessions running' : scope === 'OVERSTAY' ? 'No paid overstays' : 'No paid sessions in this period'} />} />
      {openId && <ParkingSessionDrawer id={openId} onClose={() => setOpenId(null)} />}
    </>
  );
}

function PendingPayments() {
  const [openId, setOpenId] = useState<string | null>(null);
  const { query, setPage } = useParkingPaged<ParkingPayment>('payments', '/parking/payments', { status: 'PENDING' }, 15, { refetchInterval: LIVE_REFRESH_MS });
  const columns: Column<ParkingPayment>[] = [
    { key: 'v', header: 'Vehicle', render: (p) => <strong className="plate">{fmtPlate(p.vehicleNumber)}</strong> },
    { key: 'd', header: 'For', render: (p) => <div>{p.description ?? '—'}<div><Tag>{p.purpose === 'PERMIT' ? 'Permit' : 'Session'}</Tag></div></div> },
    { key: 'a', header: 'Amount', className: 'right', render: (p) => <strong>{fmtMoney(p.amount)}</strong> },
    { key: 'r', header: 'Reference', render: (p) => p.reference ?? '—' },
    { key: 'c', header: 'Created', render: (p) => <div>{fmtRelative(p.createdAt)}<div className="muted small">{p.recordedBy ?? ''}</div></div> },
  ];
  return (
    <>
      <div className="inline-note">Payments recorded but not yet confirmed (for example bank transfers awaiting reconciliation, or monthly permits awaiting payment). Open one to confirm or mark it as failed. Running sessions that still owe money are in “Active”.</div>
      <PagedTable query={query} columns={columns} onPage={setPage} onRowClick={(p) => setOpenId(p.id)} empty={<EmptyState icon="check" title="Nothing pending" />} />
      {openId && <ParkingPaymentDrawer id={openId} onClose={() => setOpenId(null)} />}
    </>
  );
}

function MonthlyPermits() {
  const [status, setStatus] = useState<PermitStatus | ''>('');
  const [collecting, setCollecting] = useState<ParkingPermit | null>(null);
  const { query, setPage } = useParkingPaged<ParkingPermit>('permits', '/parking/permits', { type: 'PAID_MONTHLY', status: status || undefined }, 15);
  const columns: Column<ParkingPermit>[] = [
    { key: 'n', header: 'Permit', render: (p) => <strong>{p.permitNumber}</strong> },
    { key: 'v', header: 'Vehicle', render: (p) => <div className="plate">{fmtPlate(p.vehicleNumber)}<div className="muted small">{p.holderName ?? ''}</div></div> },
    { key: 'f', header: 'Flat', render: (p) => p.flat?.label ?? '—' },
    { key: 's', header: 'Slot', render: (p) => p.slot ? `${p.slot.number} · ${p.slot.area.name}` : 'No fixed slot' },
    { key: 'p', header: 'Period', render: (p) => <span className="small">{period(p.validFrom, p.validUntil)}</span> },
    { key: 'st', header: 'Status', render: (p) => <ParkingStatusBadge status={p.status} /> },
    { key: 'a', header: '', className: 'right', render: (p) => p.status === 'PENDING_PAYMENT'
      ? <Button variant="primary" icon="wallet" onClick={(e) => { e.stopPropagation(); setCollecting(p); }}>Collect payment</Button> : null },
  ];
  return (
    <>
      <div className="toolbar">
        <Tabs value={status} onChange={setStatus} options={[{ value: '', label: 'All' }, { value: 'PENDING_PAYMENT', label: 'Awaiting payment' }, { value: 'ACTIVE', label: 'Active' }, { value: 'EXPIRED', label: 'Expired' }]} />
        <span className="muted small">Issued when a resident's paid permit request is approved; active once paid.</span>
      </div>
      <PagedTable query={query} columns={columns} onPage={setPage} empty={<EmptyState icon="key" title="No monthly permits here" />} />
      {collecting && <PermitPaymentModal permit={collecting} onClose={() => setCollecting(null)} />}
    </>
  );
}

/** A permit awaiting payment already has a pending payment: confirm that one. Record a new one only if there is none. */
function PermitPaymentModal({ permit, onClose }: { permit: ParkingPermit; onClose: () => void }) {
  const q = useParkingQuery<Page<ParkingPayment>>(['payments', 'permit', permit.id], '/parking/payments', { permitId: permit.id, status: 'PENDING', size: 5 });
  if (q.isLoading) return <Modal title="Collect payment" onClose={onClose}><Spinner /></Modal>;
  const pending = q.data?.content[0];
  return pending
    ? <ConfirmPaymentModal payment={pending} onClose={onClose} />
    : <ManualPaymentModal permitId={permit.id} label={`Permit ${permit.permitNumber} · ${fmtPlate(permit.vehicleNumber)}`} onClose={onClose} />;
}
