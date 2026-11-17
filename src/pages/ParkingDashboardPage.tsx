import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CATEGORY_LABELS, LIVE_REFRESH_MS, PAYMENT_METHOD_LABELS, REQUEST_TYPE_LABELS, fmtElapsed, fmtMoney, fmtPlate, makeModel, useParkingQuery,
} from '../api/parkingApi';
import type { GuardParkingDashboard, Page, ParkingOverview, ParkingPayment, ParkingRequest, ParkingSession, Vehicle } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { Icon } from '../components/icons';
import { ParkingSessionDrawer } from '../components/parking/ParkingSessionDrawer';
import { ParkingSettingsModal } from '../components/parking/ParkingSettingsModal';
import { AreaAvailabilityList, SlotDimensions } from '../components/parking/ParkingStats';
import { ParkingStatusBadge, SessionStatusBadge } from '../components/parking/ParkingStatusBadge';
import { Button, Card, EmptyState, ErrorState, PageHeader, Spinner, StatTile } from '../components/ui';
import { fmtRelative, fmtTime } from '../format';

/** Society parking at a glance. Allocation (who a slot is for) and occupancy (a vehicle is parked) are separate measures. */
export function ParkingDashboardPage() {
  const nav = useNavigate();
  const { societies, societyId } = useAuth();
  const [settings, setSettings] = useState(false);
  const [openSession, setOpenSession] = useState<string | null>(null);
  const live = { refetchInterval: LIVE_REFRESH_MS };
  const overview = useParkingQuery<ParkingOverview>(['reports', 'overview'], '/parking/reports/overview', undefined, live);
  const dash = useParkingQuery<GuardParkingDashboard>(['guard-dashboard'], '/guards/parking/dashboard', undefined, live);
  const visitorsInside = useParkingQuery<Page<ParkingSession>>(['sessions', 'count', 'VISITOR', 'ACTIVE'], '/parking/sessions', { scope: 'ACTIVE', category: 'VISITOR', size: 1 }, live);
  const visitorRequests = useParkingQuery<Page<ParkingRequest>>(['visitor-requests', 'preview'], '/parking/visitor-requests', { status: 'PENDING', size: 4 }, live);
  const vehicles = useParkingQuery<Page<Vehicle>>(['vehicles', 'pending-preview'], '/vehicles', { status: 'PENDING', size: 4, sort: 'updatedAt,asc' });
  const requests = useParkingQuery<Page<ParkingRequest>>(['requests', 'pending-preview'], '/parking/requests', { status: 'PENDING', size: 6 });
  const payments = useParkingQuery<Page<ParkingPayment>>(['payments', 'recent'], '/parking/payments', { size: 5 });
  const society = societies.find((s) => s.societyId === societyId)?.societyName;

  if (overview.isLoading) return <Spinner />;
  if (overview.error || !overview.data) return <ErrorState error={overview.error} onRetry={() => overview.refetch()} />;
  const o = overview.data;
  const d = dash.data;
  const residentRequests = (requests.data?.content ?? []).filter((r) => r.type !== 'VISITOR_SLOT');
  const occupiedPct = o.slots.inService ? Math.round((o.slots.occupied / o.slots.inService) * 100) : 0;
  const header = (
    <PageHeader title="Parking overview" subtitle={`${society ?? 'Society'} · vehicles and parking · updated ${fmtTime(o.generatedAt)}`}
      actions={<>
        <Button icon="sliders" onClick={() => setSettings(true)}>Settings</Button>
        <Button icon="refresh" loading={overview.isFetching || dash.isFetching} onClick={() => { overview.refetch(); dash.refetch(); }}>Refresh</Button>
      </>} />
  );

  if (!o.slots.total && !o.registeredVehicles && !o.pendingVehicles) return (
    <>
      {header}
      <Card>
        <EmptyState icon="parking" title="Parking is not set up for this society yet">
          Add parking areas and their slots, then register society vehicles. Residents can register their own vehicles in the app.
        </EmptyState>
        <div className="row gap-xs center">
          <Button variant="primary" icon="layers" onClick={() => nav('/parking/areas')}>Add parking areas</Button>
          <Button icon="car" onClick={() => nav('/vehicles')}>Vehicles</Button>
          <Button icon="sliders" onClick={() => setSettings(true)}>Parking settings</Button>
        </div>
      </Card>
      {settings && <ParkingSettingsModal onClose={() => setSettings(false)} />}
    </>
  );

  return (
    <>
      {header}
      <div className="stats">
        <StatTile icon="parking" label="Total parking slots" value={o.slots.total} hint={`${o.slots.inService} in service · ${o.slots.outOfService} out of service`} onClick={() => nav('/parking/slots')} />
        <StatTile icon="key" label="Allocated slots" value={o.slots.allocated} hint="Assigned to a flat, vehicle or the society" onClick={() => nav('/parking/allocations?tab=allocations')} />
        <StatTile icon="grid" label="Unallocated slots" value={o.slots.unallocated} hint={`${o.slots.available} free to use right now`} tone="good" />
        <StatTile icon="car" label="Physically occupied" value={o.slots.occupied} hint={`${occupiedPct}% of in-service slots`} />
        <StatTile icon="clipboard" label="Registered vehicles" value={o.registeredVehicles} hint={`${o.activePermits} active permits`} onClick={() => nav('/vehicles')} />
        <StatTile icon="activity" label="Vehicles inside now" value={o.vehiclesInside} hint={o.overstays ? `${o.overstays} overstaying` : 'No overstays'} tone={o.overstays ? 'critical' : 'info'} onClick={() => nav('/parking/movements')} />
        <StatTile icon="clock" label="Pending approvals & requests" value={o.pendingVehicles + o.pendingRequests} hint={`${o.pendingVehicles} vehicles · ${o.pendingRequests} parking requests`}
          tone={o.pendingVehicles + o.pendingRequests ? 'warning' : 'good'} onClick={() => nav(o.pendingVehicles ? '/vehicles/approvals' : '/parking/allocations')} />
        <StatTile icon="userCheck" label="Active visitor parking" value={visitorsInside.data?.totalElements ?? '—'} hint={`${visitorRequests.data?.totalElements ?? 0} visitor requests waiting`} onClick={() => nav('/parking/visitors?tab=inside')} />
        <StatTile icon="wallet" label="Active paid parking" value={d?.activePaidSessions ?? '—'} hint={`${o.pendingPayments} payments pending · ${fmtMoney(o.pendingAmount)}`} onClick={() => nav('/parking/paid')} />
        <StatTile icon="login" label="Entries today" value={o.todayEntries} onClick={() => nav('/parking/movements?tab=today')} />
        <StatTile icon="logout" label="Exits today" value={o.todayExits} onClick={() => nav('/parking/movements?tab=recent')} />
        <StatTile icon="receipt" label="Confirmed revenue today" value={fmtMoney(o.revenueToday)} hint={`${fmtMoney(o.revenueThisMonth)} this month, net of refunds`} tone="good" onClick={() => nav('/parking/payments')} />
      </div>

      <div className="grid-2">
        <div className="stack">
          <Card title="Allocation and occupancy" actions={<span className="muted small">Separate measures</span>}><SlotDimensions counts={o.slots} /></Card>
          <Card title="Availability by area" actions={<Button variant="ghost" onClick={() => nav('/parking/areas')}>Areas</Button>}>
            {d ? <AreaAvailabilityList areas={d.areas} onSelect={(a) => nav(`/parking/slots?area=${a.id}`)} /> : <Spinner />}
          </Card>
          <Card title="Latest entries and exits" actions={<Button variant="ghost" onClick={() => nav('/parking/movements')}>Movements</Button>} pad={false}>
            {d?.recentSessions.length ? (
              <ul className="list">
                {d.recentSessions.slice(0, 8).map((s) => {
                  const exited = !!s.exitAt && s.status === 'COMPLETED';
                  return (
                    <li key={s.id} className="clickable" onClick={() => setOpenSession(s.id)}>
                      <div className="row gap-s">
                        <span className={`event-icon ${exited ? 'out' : 'in'}`}><Icon name={exited ? 'logout' : 'login'} size={16} /></span>
                        <div><strong className="plate">{fmtPlate(s.vehicleNumber)}</strong> <span className="muted small">{exited ? 'exited' : s.status === 'CANCELLED' ? 'entry cancelled' : 'entered'} · {CATEGORY_LABELS[s.category]}</span>
                          <div className="muted small">{fmtTime(exited ? s.exitAt : s.entryAt)} · {(exited ? s.exitGate : s.entryGate)?.name ?? '—'}{exited ? ` · stayed ${fmtElapsed(s.entryAt, s.exitAt)}` : s.slot ? ` · ${s.slot.number}` : ''}</div>
                        </div>
                      </div>
                      <SessionStatusBadge status={s.status} />
                    </li>
                  );
                })}
              </ul>
            ) : d ? <EmptyState icon="activity" title="No gate activity yet" /> : <Spinner />}
          </Card>
        </div>

        <div className="stack">
          <Card title="Waiting for approval" pad={false} actions={<Button variant="ghost" onClick={() => nav('/vehicles/approvals')}>Vehicle approvals</Button>}>
            {vehicles.data?.content.length || residentRequests.length ? (
              <ul className="list">
                {vehicles.data?.content.map((v) => (
                  <li key={v.id} className="clickable" onClick={() => nav(`/vehicles?status=PENDING&id=${v.id}`)}>
                    <div><strong className="plate">{fmtPlate(v.registrationNumber)}</strong><div className="muted small">Vehicle · {v.flat?.label ?? '—'}{makeModel(v) ? ` · ${makeModel(v)}` : ''}</div></div>
                    <span className="muted small">{fmtRelative(v.registration.submittedAt)}</span>
                  </li>
                ))}
                {residentRequests.slice(0, 4).map((r) => (
                  <li key={r.id} className="clickable" onClick={() => nav('/parking/allocations?tab=requests')}>
                    <div><strong>{REQUEST_TYPE_LABELS[r.type]}</strong><div className="muted small">{r.referenceNumber} · {r.flat.label}</div></div>
                    <span className="muted small">{fmtRelative(r.createdAt)}</span>
                  </li>
                ))}
              </ul>
            ) : vehicles.isLoading || requests.isLoading ? <Spinner /> : <EmptyState icon="check" title="All caught up">No vehicles or parking requests waiting.</EmptyState>}
          </Card>
          <Card title="Visitor parking" pad={false} actions={<Button variant="ghost" onClick={() => nav('/parking/visitors')}>Open</Button>}>
            {visitorRequests.data?.content.length ? (
              <ul className="list">
                {visitorRequests.data.content.map((r) => (
                  <li key={r.id} className="clickable" onClick={() => nav('/parking/visitors')}>
                    <div><strong>{r.visitor?.name ?? fmtPlate(r.vehicleNumber)}</strong><div className="muted small">{fmtPlate(r.vehicleNumber)} · visiting {r.flat.label}</div></div>
                    <ParkingStatusBadge status={r.status} />
                  </li>
                ))}
              </ul>
            ) : <p className="card-body muted small">No visitor parking requests waiting. {visitorsInside.data ? `${visitorsInside.data.totalElements} visitor vehicles inside.` : ''}</p>}
          </Card>
          <Card title="Paid parking" actions={<Button variant="ghost" onClick={() => nav('/parking/paid')}>Open</Button>}>
            <div className="kpis wrap">
              <div><span className="kpi-value">{d?.activePaidSessions ?? '—'}</span><span className="muted small">active sessions</span></div>
              <div><span className="kpi-value">{o.pendingPayments}</span><span className="muted small">payments pending</span></div>
              <div><span className="kpi-value">{fmtMoney(o.revenueThisMonth)}</span><span className="muted small">confirmed this month</span></div>
            </div>
          </Card>
          <Card title="Recent payments" pad={false} actions={<Button variant="ghost" onClick={() => nav('/parking/payments')}>All payments</Button>}>
            {payments.data?.content.length ? (
              <ul className="list">
                {payments.data.content.map((p) => (
                  <li key={p.id} className="clickable" onClick={() => nav('/parking/payments')}>
                    <div><strong>{fmtMoney(p.amount)}</strong> <span className="muted small">{p.method ? PAYMENT_METHOD_LABELS[p.method] : ''}</span><div className="muted small">{fmtPlate(p.vehicleNumber)} · {fmtRelative(p.paidAt ?? p.createdAt)}</div></div>
                    <ParkingStatusBadge status={p.status} label={p.status === 'PAID' ? 'Confirmed' : undefined} />
                  </li>
                ))}
              </ul>
            ) : payments.isLoading ? <Spinner /> : <EmptyState icon="receipt" title="No payments yet" />}
          </Card>
        </div>
      </div>
      {settings && <ParkingSettingsModal onClose={() => setSettings(false)} />}
      {openSession && <ParkingSessionDrawer id={openSession} onClose={() => setOpenSession(null)} />}
    </>
  );
}
