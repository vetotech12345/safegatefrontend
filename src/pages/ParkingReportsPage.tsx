import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  CATEGORY_LABELS, PARKING, PAYMENT_METHOD_LABELS, USAGE_LABELS, categoryOptions, downloadCsv, endOfDayIso, fetchAllPages, fmtElapsed, fmtMinutes, fmtMoney,
  fmtPlate, startOfDayIso, useParkingQuery, useUrlTab,
} from '../api/parkingApi';
import type { OccupancyReport, Page, ParkingOverview, ParkingPayment, ParkingSession, RevenueReport, SessionsReport } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { BarChart, HBarList } from '../components/BarChart';
import { SlotDimensions } from '../components/parking/ParkingStats';
import { ParkingStatusBadge, SessionStatusBadge } from '../components/parking/ParkingStatusBadge';
import { Button, Card, DataTable, ErrorState, Field, Input, PageHeader, Pagination, Select, Spinner, Tabs, Tag, errorMessage, useToast } from '../components/ui';
import { daysAgo, fmtDateTime, fmtDay, isoDate } from '../format';

type Kind = 'overview' | 'occupancy' | 'entries' | 'revenue';
const PRESETS = [{ label: '7 days', days: 7 }, { label: '30 days', days: 30 }, { label: '90 days', days: 90 }];
const MAX_CHART_PAGES = 10;

/** Days between two local dates (inclusive) — or months when the range is long. */
function buckets(from: string, to: string) {
  const days: string[] = [];
  for (const d = new Date(`${from}T00:00:00`); isoDate(d) <= to; d.setDate(d.getDate() + 1)) days.push(isoDate(d));
  if (days.length <= 92) return { unit: 'day' as const, keys: days, key: (iso: string) => isoDate(new Date(iso)) };
  return { unit: 'month' as const, keys: [...new Set(days.map((d) => d.slice(0, 7)))], key: (iso: string) => isoDate(new Date(iso)).slice(0, 7) };
}

export function ParkingReportsPage() {
  const [kind, setKind] = useUrlTab<Kind>(['overview', 'occupancy', 'entries', 'revenue'], 'overview', 'view');
  const [from, setFrom] = useState(daysAgo(29));
  const [to, setTo] = useState(daysAgo(0));
  const dated = kind === 'entries' || kind === 'revenue';
  return (
    <>
      <PageHeader title="Parking reports" subtitle="Society-scoped parking figures. Dates are local days; occupancy is a live snapshot. Exports contain only this society's data." />
      <div className="toolbar plain wrap">
        <Tabs value={kind} onChange={setKind} options={[
          { value: 'overview', label: 'Overview' }, { value: 'occupancy', label: 'Occupancy & areas' }, { value: 'entries', label: 'Vehicle entries' }, { value: 'revenue', label: 'Revenue & outstanding' },
        ]} />
        {dated && (
          <div className="row gap-s wrap grow-end">
            {PRESETS.map((p) => (
              <Button key={p.days} variant={from === daysAgo(p.days - 1) && to === daysAgo(0) ? 'primary' : 'ghost'} onClick={() => { setFrom(daysAgo(p.days - 1)); setTo(daysAgo(0)); }}>{p.label}</Button>
            ))}
            <Field label="From"><Input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></Field>
            <Field label="To"><Input type="date" value={to} min={from} max={daysAgo(0)} onChange={(e) => e.target.value && setTo(e.target.value)} /></Field>
          </div>
        )}
      </div>
      {kind === 'overview' && <OverviewReport />}
      {kind === 'occupancy' && <OccupancyView />}
      {kind === 'entries' && <EntriesReport from={from} to={to} />}
      {kind === 'revenue' && <RevenueView from={from} to={to} />}
    </>
  );
}

function OverviewReport() {
  const q = useParkingQuery<ParkingOverview>(['reports', 'overview'], '/parking/reports/overview');
  if (q.isLoading) return <Spinner />;
  if (!q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const o = q.data;
  const rows: [string, string | number][] = [
    ['Total slots', o.slots.total], ['In service', o.slots.inService], ['Out of service', o.slots.outOfService], ['Allocated', o.slots.allocated],
    ['Unallocated', o.slots.unallocated], ['Physically occupied', o.slots.occupied], ['Reserved', o.slots.reserved], ['Available now', o.slots.available],
    ['Registered vehicles', o.registeredVehicles], ['Vehicles awaiting approval', o.pendingVehicles], ['Vehicles inside', o.vehiclesInside],
    ['Active allocations', o.activeAllocations], ['Active permits', o.activePermits], ['Expired permits', o.expiredPermits], ['Pending parking requests', o.pendingRequests],
    ['Overstays now', o.overstays], ['Entries today', o.todayEntries], ['Exits today', o.todayExits], ['Pending payments', o.pendingPayments],
    ['Pending amount', fmtMoney(o.pendingAmount)], ['Confirmed revenue today', fmtMoney(o.revenueToday)], ['Confirmed revenue this month', fmtMoney(o.revenueThisMonth)],
  ];
  return (
    <>
      <div className="stats four">
        {rows.slice(0, 8).map(([l, v]) => <div key={l} className="stat"><div className="stat-label">{l}</div><div className="stat-value">{v}</div></div>)}
      </div>
      <Card title={`Snapshot · ${fmtDateTime(o.generatedAt)}`} actions={<Button variant="ghost" icon="download" onClick={() => downloadCsv(`parking-overview-${isoDate(new Date())}.csv`, ['Measure', 'Value'], rows)}>Export CSV</Button>}>
        <dl className="info-list three">{rows.slice(8).map(([l, v]) => <div key={l}><dt>{l}</dt><dd><strong>{v}</strong></dd></div>)}</dl>
      </Card>
    </>
  );
}

function OccupancyView() {
  const nav = useNavigate();
  const q = useParkingQuery<OccupancyReport>(['reports', 'occupancy'], '/parking/reports/occupancy');
  if (q.isLoading) return <Spinner />;
  if (!q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const r = q.data;
  const exportCsv = () => downloadCsv(`parking-area-utilization-${isoDate(new Date())}.csv`,
    ['Area', 'Code', 'Use', 'Active', 'Total', 'In service', 'Out of service', 'Allocated', 'Occupied', 'Reserved', 'Available', 'Occupancy %'],
    r.areas.map((a) => [a.area.name, a.code, a.usage, a.active ? 'yes' : 'no', a.slots.total, a.slots.inService, a.slots.outOfService, a.slots.allocated, a.slots.occupied, a.slots.reserved, a.slots.available, a.occupancyPercent]));
  return (
    <>
      <Card title={`All slots · live at ${fmtDateTime(r.generatedAt)}`}><SlotDimensions counts={r.total} /></Card>
      <Card title="Parking area utilization" pad={false} actions={<Button variant="ghost" icon="download" onClick={exportCsv}>Export CSV</Button>}>
        <DataTable rows={r.areas.map((a) => ({ ...a, id: a.area.id }))} onRowClick={(a) => nav(`/parking/slots?area=${a.area.id}`)} columns={[
          { key: 'a', header: 'Area', render: (a) => <div><strong>{a.area.name}</strong><div className="muted small">{a.code}{a.active ? '' : ' · inactive'}</div></div> },
          { key: 'u', header: 'Use', render: (a) => <Tag>{USAGE_LABELS[a.usage]}</Tag> },
          { key: 't', header: 'Slots', className: 'right', render: (a) => a.slots.total },
          { key: 'al', header: 'Allocated', className: 'right', render: (a) => a.slots.allocated },
          { key: 'oc', header: 'Occupied', className: 'right', render: (a) => a.slots.occupied },
          { key: 'av', header: 'Available', className: 'right', render: (a) => a.slots.available },
          { key: 'os', header: 'Out of service', className: 'right', render: (a) => a.slots.outOfService || '—' },
          { key: 'p', header: 'Occupancy', render: (a) => <div className="meter-inline"><span className="meter-track"><span className="meter-fill" style={{ width: `${Math.min(100, a.occupancyPercent)}%` }} /></span><span className="small">{a.occupancyPercent}%</span></div> },
        ]} />
      </Card>
      <Card title="By intended use" pad={false}>
        <DataTable rows={r.usages.map((u) => ({ ...u, id: u.usage }))} columns={[
          { key: 'u', header: 'Use', render: (u) => USAGE_LABELS[u.usage] },
          { key: 't', header: 'Slots', className: 'right', render: (u) => u.slots.total },
          { key: 'al', header: 'Allocated', className: 'right', render: (u) => u.slots.allocated },
          { key: 'oc', header: 'Occupied', className: 'right', render: (u) => u.slots.occupied },
          { key: 'av', header: 'Available', className: 'right', render: (u) => u.slots.available },
          { key: 'os', header: 'Out of service', className: 'right', render: (u) => u.slots.outOfService || '—' },
        ]} />
      </Card>
      <p className="muted small">Occupancy % = occupied ÷ in-service slots, as calculated by the server. Historical utilisation over a date range is not available from the backend yet.</p>
    </>
  );
}

function EntriesReport({ from, to }: { from: string; to: string }) {
  const toast = useToast();
  const { societyId } = useAuth();
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [table, setTable] = useState(false);
  const [page, setPage] = useState(0);
  const [range, setRange] = useState(`${from}/${to}`);
  if (range !== `${from}/${to}`) { setRange(`${from}/${to}`); setPage(0); }
  const [exporting, setExporting] = useState(false);
  const filters = { from, to, category: category || undefined, status: status || undefined };
  const summary = useParkingQuery<SessionsReport>(['reports', 'sessions', 'summary'], '/parking/reports/sessions', { ...filters, size: 1 });
  const list = useParkingQuery<SessionsReport>(['reports', 'sessions', 'page', page], '/parking/reports/sessions', { ...filters, page, size: 15 });
  const sessionFilters = { scope: 'HISTORY', category: category || undefined, from: startOfDayIso(from), to: endOfDayIso(to) };
  // Daily counts: the report has no daily series yet, so count the stays of the range (capped, and said so).
  const series = useQuery({
    queryKey: [PARKING, societyId, 'reports', 'entries-series', sessionFilters],
    queryFn: () => fetchAllPages<ParkingSession>('/parking/sessions', sessionFilters, MAX_CHART_PAGES),
  });
  const b = buckets(from, to);
  const counts = new Map<string, number>();
  for (const s of series.data?.rows ?? []) if (!status || s.status === status || (status === 'ACTIVE' && s.status === 'OVERSTAY')) counts.set(b.key(s.entryAt), (counts.get(b.key(s.entryAt)) ?? 0) + 1);
  const chart = b.keys.map((k) => ({ label: b.unit === 'day' ? k : `${k}-01`, value: counts.get(k) ?? 0 }));

  async function exportSessions() {
    setExporting(true);
    try {
      const { rows, total, truncated } = await fetchAllPages<ParkingSession>('/parking/sessions', sessionFilters);
      const picked = rows.filter((s) => !status || s.status === status || (status === 'ACTIVE' && s.status === 'OVERSTAY'));
      downloadCsv(`parking-entries-${from}-to-${to}.csv`,
        ['Vehicle', 'Type', 'Category', 'Flat', 'Visitor', 'Slot', 'Area', 'Entry', 'Entry gate', 'Exit', 'Exit gate', 'Status', 'Charge', 'Currency', 'Payment', 'Emergency override'],
        picked.map((s) => [s.vehicleNumber, s.vehicleType, s.category, s.flat?.label ?? '', s.visitorName ?? '', s.slot?.number ?? '', s.slot?.area.name ?? '', s.entryAt, s.entryGate?.name ?? '',
          s.exitAt ?? '', s.exitGate?.name ?? '', s.status, s.charges?.final?.amount ?? s.charges?.estimated?.amount ?? '', s.charges?.final?.currency ?? s.charges?.estimated?.currency ?? '',
          s.charges?.paymentStatus ?? '', s.emergencyOverride ? 'yes' : '']));
      toast(truncated ? `Exported the latest ${rows.length} of ${total} stays. Narrow the dates to export the rest.` : `Exported ${picked.length} stays`);
    } catch (e) {
      toast(errorMessage(e), 'critical');
    } finally {
      setExporting(false);
    }
  }

  const r = summary.data;
  return (
    <>
      <div className="toolbar plain wrap">
        <div className="row gap-s wrap">
          <Select value={category} onChange={(e) => { setCategory(e.target.value); setPage(0); }} placeholder="All vehicles" options={categoryOptions()} aria-label="Vehicle category" />
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }} placeholder="Any status" aria-label="Session status"
            options={[{ value: 'ACTIVE', label: 'Still inside' }, { value: 'COMPLETED', label: 'Exited' }, { value: 'CANCELLED', label: 'Cancelled' }]} />
        </div>
        <Button icon="download" loading={exporting} onClick={exportSessions}>Export stays CSV</Button>
      </div>
      {summary.isLoading ? <Spinner /> : !r ? <ErrorState error={summary.error} onRetry={() => summary.refetch()} /> : (
        <div className="stats four">
          {([['Entries', r.totalSessions], ['Paid stays', r.paidSessions], ['Overstays', r.overstays], ['Average stay', r.averageDurationMinutes ? fmtMinutes(r.averageDurationMinutes) : '—']] as [string, string | number][])
            .map(([l, v]) => <div key={l} className="stat"><div className="stat-label">{l}</div><div className="stat-value">{v}</div></div>)}
        </div>
      )}
      <div className="grid-2">
        <Card title={`${b.unit === 'day' ? 'Daily' : 'Monthly'} vehicle entries${category ? ` · ${CATEGORY_LABELS[category as keyof typeof CATEGORY_LABELS]}` : ''}`}
          actions={<Button variant="ghost" icon={table ? 'chart' : 'table'} onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</Button>}>
          {series.isLoading ? <Spinner /> : series.error ? <ErrorState error={series.error} onRetry={() => series.refetch()} /> : table ? (
            <div className="table-wrap">
              <table className="table compact"><thead><tr><th>{b.unit === 'day' ? 'Date' : 'Month'}</th><th className="right">Entries</th></tr></thead>
                <tbody>{chart.map((c) => <tr key={c.label}><td>{b.unit === 'day' ? fmtDay(c.label) : c.label.slice(0, 7)}</td><td className="right">{c.value}</td></tr>)}</tbody></table>
            </div>
          ) : <BarChart data={chart} height={220} />}
          {series.data?.truncated && <p className="muted small">Counted from the latest {series.data.rows.length} of {series.data.total} stays; narrow the range for exact daily figures.</p>}
          {b.unit === 'month' && !table && <p className="muted small">Long range: bars are monthly totals (labelled by the first day of the month).</p>}
        </Card>
        <Card title="By category">
          {r ? <HBarList data={r.byCategory} labels={CATEGORY_LABELS} /> : <Spinner />}
          {r && r.overrideEntries > 0 && <p className="small top-gap">{r.overrideEntries} emergency override entr{r.overrideEntries === 1 ? 'y' : 'ies'} in this period.</p>}
        </Card>
      </div>
      <Card title="Stays in this period" pad={false}>
        {list.isLoading ? <Spinner /> : !list.data ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : (
          <>
            <DataTable rows={list.data.sessions.content} columns={[
              { key: 'v', header: 'Vehicle', render: (s) => <strong className="plate">{fmtPlate(s.vehicleNumber)}</strong> },
              { key: 'c', header: 'Category', render: (s) => CATEGORY_LABELS[s.category] },
              { key: 'f', header: 'Flat / visitor', render: (s) => s.visitorName ? `${s.visitorName}${s.flat ? ` → ${s.flat.label}` : ''}` : s.flat?.label ?? '—' },
              { key: 'i', header: 'Entry', render: (s) => fmtDateTime(s.entryAt) },
              { key: 'o', header: 'Exit', render: (s) => fmtDateTime(s.exitAt) },
              { key: 'd', header: 'Duration', render: (s) => fmtElapsed(s.entryAt, s.exitAt) },
              { key: 'm', header: 'Charge', className: 'right', render: (s) => (s.charges ? fmtMoney(s.charges.final ?? s.charges.estimated) : '—') },
              { key: 's', header: 'Status', render: (s) => <SessionStatusBadge status={s.status} /> },
            ]} />
            <Pagination page={list.data.sessions as Page<unknown>} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  );
}

function RevenueView({ from, to }: { from: string; to: string }) {
  const nav = useNavigate();
  const q = useParkingQuery<RevenueReport>(['reports', 'revenue', from, to], '/parking/reports/revenue', { from, to });
  const pending = useParkingQuery<Page<ParkingPayment>>(['payments', 'pending-report'], '/parking/payments', { status: 'PENDING', size: 10 });
  const [table, setTable] = useState(false);
  if (q.isLoading) return <Spinner />;
  if (!q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const r = q.data;
  const b = buckets(from, to);
  const source = b.unit === 'day' ? r.daily : r.monthly;
  const byKey = new Map(source.map((x) => [x.key, x]));
  // Chart heights only (rounded rupees); every printed amount is the server's string.
  const chart = b.keys.map((k) => ({ label: b.unit === 'day' ? k : `${k}-01`, value: Math.round(Number(byKey.get(k)?.amount.amount ?? 0)) }));
  const exportCsv = () => downloadCsv(`parking-revenue-${from}-to-${to}.csv`, ['Section', 'Key', 'Amount', 'Currency', 'Payments'], [
    ['Total', 'Collected', r.collected.amount, r.currency, r.collectedCount], ['Total', 'Refunded', r.refunded.amount, r.currency, ''],
    ['Total', 'Waived', r.waived.amount, r.currency, ''], ['Total', 'Net', r.net.amount, r.currency, ''], ['Total', 'Pending (now)', r.pendingAmount.amount, r.currency, r.pendingCount],
    ...r.daily.map((x) => ['Daily', x.key, x.amount.amount, x.amount.currency, x.count]),
    ...r.monthly.map((x) => ['Monthly', x.key, x.amount.amount, x.amount.currency, x.count]),
    ...r.byMethod.map((x) => ['By method', x.key, x.amount.amount, x.amount.currency, x.count]),
    ...r.byPurpose.map((x) => ['By purpose', x.key, x.amount.amount, x.amount.currency, x.count]),
  ]);
  const amounts = (xs: typeof r.byMethod) => Object.fromEntries(xs.map((x) => [x.key, Math.round(Number(x.amount.amount))]));
  return (
    <>
      <div className="stats four">
        {([['Collected (confirmed)', fmtMoney(r.collected), `${r.collectedCount} payments`], ['Refunded', fmtMoney(r.refunded), ''], ['Net revenue', fmtMoney(r.net), 'Collected − refunded'],
          ['Pending now', fmtMoney(r.pendingAmount), `${r.pendingCount} payments`]] as [string, string, string][])
          .map(([l, v, h]) => <div key={l} className="stat"><div className="stat-label">{l}</div><div className="stat-value">{v}</div>{h && <div className="stat-hint">{h}</div>}</div>)}
      </div>
      <Card title={`${b.unit === 'day' ? 'Daily' : 'Monthly'} confirmed revenue (${r.currency})`} actions={<div className="row gap-xs">
        <Button variant="ghost" icon={table ? 'chart' : 'table'} onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</Button>
        <Button variant="ghost" icon="download" onClick={exportCsv}>Export CSV</Button>
      </div>}>
        {table ? (
          <div className="table-wrap">
            <table className="table compact"><thead><tr><th>{b.unit === 'day' ? 'Date' : 'Month'}</th><th className="right">Collected</th><th className="right">Payments</th></tr></thead>
              <tbody>{source.map((x) => <tr key={x.key}><td>{b.unit === 'day' ? fmtDay(x.key) : x.key}</td><td className="right">{fmtMoney(x.amount)}</td><td className="right">{x.count}</td></tr>)}</tbody></table>
            {!source.length && <p className="muted small">No confirmed payments in this period.</p>}
          </div>
        ) : <BarChart data={chart} height={220} unit={` ${r.currency}`} />}
        <p className="muted small">Counts confirmed payments by the day they were paid. Waivers are adjustments and are not revenue. Refunds are subtracted in “Net revenue”.</p>
      </Card>
      <div className="grid-2">
        <Card title={`Collected by method (${r.currency})`}><HBarList data={amounts(r.byMethod)} labels={PAYMENT_METHOD_LABELS} /></Card>
        <Card title={`Collected by purpose (${r.currency})`}><HBarList data={amounts(r.byPurpose)} labels={{ SESSION: 'Parking sessions', PERMIT: 'Permits' }} /></Card>
      </div>
      <Card title="Outstanding payments" pad={false} actions={<Button variant="ghost" onClick={() => nav('/parking/payments?status=PENDING')}>All pending</Button>}>
        {pending.isLoading ? <Spinner /> : pending.data?.content.length ? (
          <ul className="list">
            {pending.data.content.map((p) => (
              <li key={p.id} className="clickable" onClick={() => nav('/parking/payments?status=PENDING')}>
                <div><strong>{fmtMoney(p.amount)}</strong> <span className="muted small">{p.description}</span><div className="muted small">{fmtPlate(p.vehicleNumber)} · since {fmtDateTime(p.createdAt)}</div></div>
                <ParkingStatusBadge status={p.status} />
              </li>
            ))}
          </ul>
        ) : <p className="card-body muted small">No pending payments.</p>}
      </Card>
    </>
  );
}
