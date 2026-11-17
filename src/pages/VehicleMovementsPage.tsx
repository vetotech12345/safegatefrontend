import { useState } from 'react';
import {
  CATEGORY_LABELS, LIVE_REFRESH_MS, VEHICLE_TYPE_LABELS, categoryOptions, endOfDayIso, fmtElapsed, fmtPlate, startOfDayIso, useParkingPaged, useParkingQuery,
  useUrlTab,
} from '../api/parkingApi';
import type { Gate, GuardParkingDashboard, ParkingSession, VehicleSearchField, VehicleSearchResult } from '../api/types';
import { ParkingSessionDrawer } from '../components/parking/ParkingSessionDrawer';
import { ParkingStatusBadge, SessionStatusBadge } from '../components/parking/ParkingStatusBadge';
import { VehicleDetailsDrawer } from '../components/parking/VehicleDetailsDrawer';
import { Icon } from '../components/icons';
import {
  Button, Card, DataTable, EmptyState, ErrorState, Field, Input, PageHeader, Pagination, SearchInput, Select, Spinner, StatTile, Tabs, Tag, type Column,
} from '../components/ui';
import { daysAgo, fmtDateTime, fmtTime } from '../format';

type Tab = 'inside' | 'today' | 'recent' | 'all';
const GATE_PAGE = 100;

/**
 * Gate log of vehicles. Guards record entries and exits in the SafeGate app; this page polls the backend every 30 s
 * (no push channel for the web admin). Each row is one stay (entry → exit). Registration approval and physical
 * entry are separate: an approved vehicle may be outside, and an emergency vehicle may enter without approval.
 */
export function VehicleMovementsPage() {
  const [tab, setTab] = useUrlTab<Tab>(['inside', 'today', 'recent', 'all'], 'inside');
  const [openSession, setOpenSession] = useState<string | null>(null);
  const [openVehicle, setOpenVehicle] = useState<string | null>(null);
  const dash = useParkingQuery<GuardParkingDashboard>(['guard-dashboard'], '/guards/parking/dashboard', undefined, { refetchInterval: LIVE_REFRESH_MS });
  const d = dash.data;
  return (
    <>
      <PageHeader title="Vehicle movements" subtitle="Entries and exits recorded by guards in the SafeGate app. Refreshes every 30 seconds."
        actions={<Button icon="refresh" loading={dash.isFetching} onClick={() => dash.refetch()}>Refresh</Button>} />
      <div className="stats">
        <StatTile icon="car" label="Vehicles inside" value={d?.vehiclesInside ?? '—'} onClick={() => setTab('inside')} />
        <StatTile icon="login" label="Entries today" value={d?.todayEntries ?? '—'} onClick={() => setTab('today')} />
        <StatTile icon="logout" label="Exits today" value={d?.todayExits ?? '—'} onClick={() => setTab('recent')} />
        <StatTile icon="clock" label="Overstaying" value={d?.overstayCount ?? '—'} tone={d?.overstayCount ? 'critical' : 'good'} hint={d ? `${d.visitorVehiclesWaiting} approved visitors expected` : undefined} />
      </div>
      <Card pad={false}>
        <div className="toolbar">
          <Tabs value={tab} onChange={setTab} options={[
            { value: 'inside', label: 'Inside now', count: d?.vehiclesInside }, { value: 'today', label: "Today's entries", count: d?.todayEntries },
            { value: 'recent', label: 'Latest activity' }, { value: 'all', label: 'All history' },
          ]} />
        </div>
        {tab === 'recent'
          ? <RecentActivity dash={dash} onOpen={setOpenSession} />
          : <SessionLog key={tab} tab={tab} onOpen={setOpenSession} />}
      </Card>
      <VehicleLookup onVehicle={setOpenVehicle} onSession={setOpenSession} />
      {openSession && <ParkingSessionDrawer id={openSession} onClose={() => setOpenSession(null)} />}
      {openVehicle && <VehicleDetailsDrawer id={openVehicle} onClose={() => setOpenVehicle(null)} />}
    </>
  );
}

function SessionLog({ tab, onOpen }: { tab: Exclude<Tab, 'recent'>; onOpen: (id: string) => void }) {
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const [gateId, setGateId] = useState('');
  const [from, setFrom] = useState(daysAgo(6));
  const [to, setTo] = useState(daysAgo(0));
  const gates = useParkingQuery<Gate[]>(['gates'], '/gates', undefined, { staleTime: 300_000 });
  const today = daysAgo(0);
  const filters = {
    scope: tab === 'inside' ? 'ACTIVE' : 'HISTORY', category: category || undefined, q: q || undefined,
    from: tab === 'today' ? startOfDayIso(today) : tab === 'all' && from ? startOfDayIso(from) : undefined,
    to: tab === 'today' ? endOfDayIso(today) : tab === 'all' && to ? endOfDayIso(to) : undefined,
  };
  // The sessions API has no gate filter: with a gate chosen, load one large page and filter it here (and say so).
  const { query, setPage } = useParkingPaged<ParkingSession>('sessions', '/parking/sessions', filters, gateId ? GATE_PAGE : 20,
    { refetchInterval: tab === 'all' ? undefined : LIVE_REFRESH_MS });
  const rows = (query.data?.content ?? []).filter((s) => !gateId || s.entryGate?.id === gateId || s.exitGate?.id === gateId);

  const columns: Column<ParkingSession>[] = [
    { key: 'v', header: 'Vehicle', render: (s) => <div><strong className="plate">{fmtPlate(s.vehicleNumber)}</strong><div className="muted small">{VEHICLE_TYPE_LABELS[s.vehicleType]}</div></div> },
    { key: 'c', header: 'Category', render: (s) => <div><Tag>{CATEGORY_LABELS[s.category]}</Tag>{s.emergencyOverride && <div className="small text-critical">Override</div>}</div> },
    { key: 'f', header: 'Flat / visitor', render: (s) => <div>{s.flat?.label ?? '—'}{s.visitorName && <div className="muted small">{s.visitorName}</div>}</div> },
    { key: 'sl', header: 'Slot', render: (s) => s.slot ? <div>{s.slot.number}<div className="muted small">{s.slot.area.name}</div></div> : '—' },
    { key: 'in', header: 'Entry', render: (s) => <div>{fmtDateTime(s.entryAt)}<div className="muted small">{s.entryGate?.name ?? ''}</div></div> },
    { key: 'out', header: 'Exit', render: (s) => s.exitAt ? <div>{fmtDateTime(s.exitAt)}<div className="muted small">{s.exitGate?.name ?? ''}</div></div> : <span className="muted">—</span> },
    { key: 'd', header: 'Duration', render: (s) => fmtElapsed(s.entryAt, s.exitAt) },
    { key: 's', header: 'Status', render: (s) => <SessionStatusBadge status={s.status} /> },
  ];

  return (
    <>
      <div className="toolbar">
        <div className="row gap-s wrap">
          <Select value={category} onChange={(e) => setCategory(e.target.value)} placeholder="All categories" options={categoryOptions()} aria-label="Vehicle category" />
          <Select value={gateId} onChange={(e) => setGateId(e.target.value)} placeholder="All gates" options={(gates.data ?? []).map((g) => ({ value: g.id, label: g.name }))} aria-label="Gate" />
          {tab === 'all' && <>
            <Field label="Entered from"><Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="to"><Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></Field>
          </>}
        </div>
        <SearchInput value={q} onChange={setQ} placeholder="Vehicle number" />
      </div>
      {gateId && query.data && query.data.totalElements > query.data.content.length && (
        <div className="inline-note">The gate filter covers the latest {query.data.content.length} of {query.data.totalElements} stays in this view; narrow the dates or category to see older ones.</div>
      )}
      {query.isLoading ? <Spinner /> : query.error ? <ErrorState error={query.error} onRetry={() => query.refetch()} /> : (
        <>
          <DataTable rows={rows} columns={columns} onRowClick={(s) => onOpen(s.id)}
            empty={<EmptyState icon="car" title={tab === 'inside' ? 'No vehicles inside' : 'No movements match'} />} />
          {query.data && !gateId && <Pagination page={query.data} onPage={setPage} />}
        </>
      )}
    </>
  );
}

/** The ten most recently updated stays from the guard dashboard, shown as their latest gate event. */
function RecentActivity({ dash, onOpen }: { dash: { data?: GuardParkingDashboard; isLoading: boolean; error: unknown; refetch: () => unknown }; onOpen: (id: string) => void }) {
  if (dash.isLoading) return <Spinner />;
  if (!dash.data) return <ErrorState error={dash.error} onRetry={() => dash.refetch()} />;
  const events = dash.data.recentSessions;
  if (!events.length) return <EmptyState icon="activity" title="No gate activity yet" />;
  return (
    <ul className="list">
      {events.map((s) => {
        const exited = !!s.exitAt && s.status === 'COMPLETED';
        const label = s.status === 'CANCELLED' ? 'Entry cancelled' : exited ? 'Exited' : s.emergencyOverride ? 'Emergency entry' : 'Entered';
        return (
          <li key={s.id} className="clickable" onClick={() => onOpen(s.id)}>
            <div className="row gap-s">
              <span className={`event-icon ${exited ? 'out' : 'in'}`}><Icon name={exited ? 'logout' : 'login'} size={16} /></span>
              <div><strong className="plate">{fmtPlate(s.vehicleNumber)}</strong> <span className="muted small">{label} · {CATEGORY_LABELS[s.category]}{s.flat ? ` · ${s.flat.label}` : ''}</span>
                <div className="muted small">{fmtTime(exited ? s.exitAt : s.entryAt)} · {(exited ? s.exitGate : s.entryGate)?.name ?? '—'}{s.slot ? ` · ${s.slot.number}` : ''}{exited ? ` · stayed ${fmtElapsed(s.entryAt, s.exitAt)}` : ''}</div>
              </div>
            </div>
            <SessionStatusBadge status={s.status} />
          </li>
        );
      })}
    </ul>
  );
}

const SEARCH_BY: { value: VehicleSearchField; label: string }[] = [
  { value: 'VEHICLE', label: 'Vehicle number' }, { value: 'FLAT', label: 'Flat' }, { value: 'SLOT', label: 'Slot' }, { value: 'PERMIT', label: 'Permit' },
];

/** Quick lookup (GET /parking/vehicles/search). Results carry role labels only, no contact details. */
function VehicleLookup({ onVehicle, onSession }: { onVehicle: (id: string) => void; onSession: (id: string) => void }) {
  const [by, setBy] = useState<VehicleSearchField>('VEHICLE');
  const [q, setQ] = useState('');
  const term = q.trim();
  const results = useParkingQuery<VehicleSearchResult[]>(['vehicle-search', by, term], '/parking/vehicles/search', { q: term, by }, { enabled: term.length >= 2 });
  return (
    <Card title="Find a vehicle" actions={<span className="muted small">Who is it, where does it park, is it inside?</span>}>
      <div className="row gap-s wrap">
        <Select value={by} onChange={(e) => setBy(e.target.value as VehicleSearchField)} options={SEARCH_BY} aria-label="Search by" />
        <SearchInput value={q} onChange={setQ} placeholder={by === 'VEHICLE' ? 'e.g. MH12AB' : by === 'FLAT' ? 'e.g. A-1204' : by === 'SLOT' ? 'e.g. B1-004' : 'e.g. GW-P-0012'} />
      </div>
      {term.length >= 2 && (results.isLoading ? <Spinner /> : results.error ? <ErrorState error={results.error} /> : results.data?.length ? (
        <ul className="list bordered top-gap">
          {results.data.map((r, i) => (
            <li key={`${r.vehicleNumber}-${i}`} className={r.vehicleId || r.activeSessionId ? 'clickable' : ''}
              onClick={() => (r.vehicleId ? onVehicle(r.vehicleId) : r.activeSessionId && onSession(r.activeSessionId))}>
              <div><strong className="plate">{fmtPlate(r.vehicleNumber)}</strong> <span className="muted small">{VEHICLE_TYPE_LABELS[r.vehicleType]} · {CATEGORY_LABELS[r.category]}{r.ownerLabel ? ` · ${r.ownerLabel}` : ''}</span>
                <div className="muted small">{r.slot ? `Slot ${r.slot.number}` : 'No slot'}{r.permit ? ` · permit ${r.permit.permitNumber}` : ''}</div>
              </div>
              <div className="row gap-xs">
                {r.registrationStatus && <ParkingStatusBadge status={r.registrationStatus} />}
                {r.insideNow ? <ParkingStatusBadge status="INSIDE" label="Inside" /> : <span className="muted small">Outside</span>}
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="muted small top-gap">No match.</p>)}
    </Card>
  );
}
