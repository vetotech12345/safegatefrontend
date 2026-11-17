import { useState } from 'react';
import {
  LIVE_REFRESH_MS, VEHICLE_TYPE_LABELS, fmtElapsed, fmtMoney, fmtPlate, maskMobile, useParkingConfig, useParkingPaged, useParkingQuery, useUrlTab,
} from '../api/parkingApi';
import type { Page, ParkingAvailability, ParkingRequest, ParkingRequestStatus, ParkingSession } from '../api/types';
import { ParkingSessionDrawer } from '../components/parking/ParkingSessionDrawer';
import { Meter } from '../components/parking/ParkingStats';
import { ParkingStatusBadge, SessionStatusBadge } from '../components/parking/ParkingStatusBadge';
import { ApproveRequestModal, RejectRequestModal, RequestDrawer } from '../components/parking/RequestWidgets';
import { Button, Card, EmptyState, PageHeader, PagedTable, SearchInput, Spinner, StatTile, Tabs, type Column } from '../components/ui';
import { fmtDateTime, fmtRelative } from '../format';

type Tab = 'requests' | 'inside' | 'overstay' | 'history';

/**
 * Visitor parking: requests residents raise in the app (linked to the visitor log), the visitor slots, and visitor
 * vehicles inside. Guards check the visitor and record entry / exit in the app; this page shows the latest state.
 */
export function VisitorParkingPage() {
  const config = useParkingConfig();
  const [tab, setTab] = useUrlTab<Tab>(['requests', 'inside', 'overstay', 'history'], 'requests');
  const live = { refetchInterval: LIVE_REFRESH_MS };
  const pending = useParkingQuery<Page<ParkingRequest>>(['visitor-requests', 'count', 'PENDING'], '/parking/visitor-requests', { status: 'PENDING', size: 1 }, live);
  const inside = useParkingQuery<Page<ParkingSession>>(['sessions', 'count', 'VISITOR', 'ACTIVE'], '/parking/sessions', { scope: 'ACTIVE', category: 'VISITOR', size: 1 }, live);
  const over = useParkingQuery<Page<ParkingSession>>(['sessions', 'count', 'VISITOR', 'OVERSTAY'], '/parking/sessions', { scope: 'OVERSTAY', category: 'VISITOR', size: 1 }, live);
  const cars = useParkingQuery<ParkingAvailability>(['availability', 'VISITOR', 'CAR'], '/parking/availability', { usage: 'VISITOR', vehicleType: 'CAR' }, live);
  const bikes = useParkingQuery<ParkingAvailability>(['availability', 'VISITOR', 'BIKE'], '/parking/availability', { usage: 'VISITOR', vehicleType: 'BIKE' }, live);
  const c = config.data;

  return (
    <>
      <PageHeader title="Visitor parking" subtitle="Residents request parking for their visitors in the SafeGate app; guards verify the visitor and vehicle at the gate. Requests reuse the visitor log, not a separate visitor list." />
      {c && !c.visitorParkingEnabled && <div className="inline-note card">Visitor parking is switched off for this society, so residents can't request it. Turn it on in Parking overview → Settings.</div>}
      {c?.visitorParkingEnabled && c.visitorParkingAutoApprove && <div className="inline-note card">Auto-approval is on: requests are approved automatically when a suitable slot is free. Only the others wait here.</div>}
      <div className="stats">
        <StatTile icon="clipboard" label="Waiting for approval" value={pending.data?.totalElements ?? '—'} tone={pending.data?.totalElements ? 'warning' : 'good'} onClick={() => setTab('requests')} />
        <StatTile icon="car" label="Visitor vehicles inside" value={inside.data?.totalElements ?? '—'} onClick={() => setTab('inside')} />
        <StatTile icon="clock" label="Overstaying" value={over.data?.totalElements ?? '—'} tone={over.data?.totalElements ? 'critical' : 'good'} onClick={() => setTab('overstay')} />
        <StatTile icon="parking" label="Free visitor slots" value={cars.data ? `${cars.data.availableSlots} / ${cars.data.totalSlots}` : '—'}
          hint={bikes.data ? `cars · two-wheelers ${bikes.data.availableSlots} / ${bikes.data.totalSlots}` : 'cars'} />
      </div>
      <Card title="Visitor parking slots" actions={<span className="muted small">Visitor and common-use slots in service, not allocated or occupied</span>}>
        {cars.data || bikes.data ? (
          <div className="meters">
            {[cars.data, bikes.data].filter((a): a is ParkingAvailability => !!a && a.totalSlots > 0).map((a) => (
              <div key={a.vehicleType} className="stack-s">
                <Meter label={`${a.vehicleType === 'CAR' ? 'Cars' : 'Two-wheelers'}: free for the next 4 h`} value={a.availableSlots} total={a.totalSlots} />
                <div className="muted small">{a.areas.map((x) => `${x.area.name} ${x.available}/${x.total}`).join(' · ')}</div>
              </div>
            ))}
            {cars.data && bikes.data && !cars.data.totalSlots && !bikes.data.totalSlots && <p className="muted small">No visitor slots. Create an area or slots with “Visitor” or “Common use”.</p>}
            {cars.data?.paidAlternativeAvailable && <p className="small">Visitor slots are full, but paid parking has space.</p>}
          </div>
        ) : <Spinner />}
      </Card>
      <Card pad={false}>
        <div className="toolbar">
          <Tabs value={tab} onChange={setTab} options={[
            { value: 'requests', label: 'Requests', count: pending.data?.totalElements }, { value: 'inside', label: 'Inside now', count: inside.data?.totalElements },
            { value: 'overstay', label: 'Overstays', count: over.data?.totalElements }, { value: 'history', label: 'History' },
          ]} />
        </div>
        {tab === 'requests' ? <RequestsView /> : <SessionsView key={tab} scope={tab === 'inside' ? 'ACTIVE' : tab === 'overstay' ? 'OVERSTAY' : 'HISTORY'} />}
      </Card>
    </>
  );
}

function RequestsView() {
  const [status, setStatus] = useState<ParkingRequestStatus | ''>('PENDING');
  const [openId, setOpenId] = useState<string | null>(null);
  const [acting, setActing] = useState<{ r: ParkingRequest; kind: 'approve' | 'reject' } | null>(null);
  const { query, setPage } = useParkingPaged<ParkingRequest>('visitor-requests', '/parking/visitor-requests', { status: status || undefined }, 15, { refetchInterval: LIVE_REFRESH_MS });
  const columns: Column<ParkingRequest>[] = [
    { key: 'v', header: 'Visitor', render: (r) => <div><strong>{r.visitor?.name ?? '—'}</strong><div className="muted small">{maskMobile(r.visitor?.mobile)}{r.visitor?.purpose ? ` · ${r.visitor.purpose}` : ''}</div></div> },
    { key: 'n', header: 'Vehicle', render: (r) => <div className="plate">{fmtPlate(r.vehicleNumber)}<div className="muted small">{r.vehicleType ? VEHICLE_TYPE_LABELS[r.vehicleType] : ''}{r.rate ? ' · paid' : ''}</div></div> },
    { key: 'f', header: 'Visiting', render: (r) => <div>{r.flat.label}<div className="muted small">{r.requestedBy ?? ''}</div></div> },
    { key: 'e', header: 'Expected', render: (r) => <div className="small">{fmtDateTime(r.visitor?.expectedArrival ?? r.validFrom)}<div className="muted">until {fmtDateTime(r.visitor?.expectedDeparture ?? r.validUntil)}</div></div> },
    { key: 's', header: 'Status', render: (r) => <div><ParkingStatusBadge status={r.status} />{r.assignedSlot && <div className="muted small">Slot {r.assignedSlot.number}</div>}{r.status === 'PENDING' && <div className="muted small">{fmtRelative(r.createdAt)}</div>}</div> },
    { key: 'a', header: '', className: 'right', render: (r) => r.status === 'PENDING' ? (
      <div className="row gap-xs" onClick={(e) => e.stopPropagation()}>
        <Button variant="primary" icon="check" onClick={() => setActing({ r, kind: 'approve' })}>Approve</Button>
        <Button variant="ghost" onClick={() => setActing({ r, kind: 'reject' })}>Reject</Button>
      </div>) : null },
  ];
  return (
    <>
      <div className="toolbar">
        <Tabs value={status} onChange={setStatus} options={[{ value: 'PENDING', label: 'Pending' }, { value: 'APPROVED', label: 'Approved' }, { value: 'REJECTED', label: 'Rejected' }, { value: '', label: 'All' }]} />
      </div>
      <PagedTable query={query} columns={columns} onPage={setPage} onRowClick={(r) => setOpenId(r.id)}
        empty={<EmptyState icon="userCheck" title={status === 'PENDING' ? 'No visitor parking requests waiting' : 'No requests here'} />} />
      {openId && <RequestDrawer id={openId} onClose={() => setOpenId(null)} onAct={(r, kind) => setActing({ r, kind })} />}
      {acting?.kind === 'approve' && <ApproveRequestModal request={acting.r} onClose={() => setActing(null)} />}
      {acting?.kind === 'reject' && <RejectRequestModal request={acting.r} onClose={() => setActing(null)} />}
    </>
  );
}

function SessionsView({ scope }: { scope: 'ACTIVE' | 'OVERSTAY' | 'HISTORY' }) {
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const { query, setPage } = useParkingPaged<ParkingSession>('sessions', '/parking/sessions', { scope, category: 'VISITOR', q: q || undefined }, 15,
    { refetchInterval: scope === 'HISTORY' ? undefined : LIVE_REFRESH_MS });
  const columns: Column<ParkingSession>[] = [
    { key: 'v', header: 'Vehicle', render: (s) => <div><strong className="plate">{fmtPlate(s.vehicleNumber)}</strong><div className="muted small">{VEHICLE_TYPE_LABELS[s.vehicleType]}</div></div> },
    { key: 'n', header: 'Visitor', render: (s) => <div>{s.visitorName ?? '—'}<div className="muted small">{s.flat?.label ?? ''}</div></div> },
    { key: 'sl', header: 'Slot', render: (s) => s.slot ? `${s.slot.number}` : '—' },
    { key: 'in', header: 'Entry', render: (s) => <div>{fmtDateTime(s.entryAt)}<div className="muted small">{s.entryGate?.name ?? ''}</div></div> },
    { key: 'out', header: scope === 'HISTORY' ? 'Exit' : 'Allowed until', render: (s) => scope === 'HISTORY' ? fmtDateTime(s.exitAt) : fmtDateTime(s.validUntil) },
    { key: 'd', header: 'Duration', render: (s) => fmtElapsed(s.entryAt, s.exitAt) },
    { key: 'c', header: 'Charge', render: (s) => s.charges ? fmtMoney(s.charges.final ?? s.charges.estimated) : <span className="muted">Free</span> },
    { key: 's', header: 'Status', render: (s) => <SessionStatusBadge status={s.status} /> },
  ];
  return (
    <>
      <div className="toolbar"><SearchInput value={q} onChange={setQ} placeholder="Vehicle number" /></div>
      <PagedTable query={query} columns={columns} onPage={setPage} onRowClick={(s) => setOpenId(s.id)}
        empty={<EmptyState icon="car" title={scope === 'OVERSTAY' ? 'No visitor overstays' : scope === 'ACTIVE' ? 'No visitor vehicles inside' : 'No visitor parking yet'} />} />
      {openId && <ParkingSessionDrawer id={openId} onClose={() => setOpenId(null)} />}
    </>
  );
}
