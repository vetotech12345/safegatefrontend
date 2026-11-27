import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { http } from '../api/client';
import type { AdminDashboard, Complaint, Page, Resident, VisitorReport } from '../api/types';
import { BarChart } from '../components/BarChart';
import { Button, Card, EmptyState, ErrorState, PageHeader, Spinner, StatTile, StatusBadge } from '../components/ui';
import { daysAgo, fmtRelative, fmtTime } from '../format';
import { useAuth } from '../auth/AuthContext';

export function DashboardPage() {
  const nav = useNavigate();
  const { user } = useAuth();
  const dash = useQuery({ queryKey: ['dashboard'], queryFn: () => http.get<AdminDashboard>('/admin/dashboard'), refetchInterval: 60_000 });
  const report = useQuery({ queryKey: ['report', 'visitors', 14], queryFn: () => http.get<VisitorReport>('/reports/visitors', { from: daysAgo(13), to: daysAgo(0) }) });
  const pending = useQuery({ queryKey: ['residents', 'pending-preview'], queryFn: () => http.get<Page<Resident>>('/residents', { status: 'PENDING', size: 5 }) });
  const complaints = useQuery({ queryKey: ['complaints', 'open-preview'], queryFn: () => http.get<Page<Complaint>>('/complaints', { status: 'OPEN', size: 5 }) });

  if (dash.isLoading) return <Spinner />;
  if (dash.error || !dash.data) return <ErrorState error={dash.error} onRetry={() => dash.refetch()} />;
  const d = dash.data;
  const occupancy = d.totalFlats ? Math.round((d.occupiedFlats / d.totalFlats) * 100) : 0;
  // Greeting follows the time of the last refresh (every 60 s), which keeps render pure.
  const hour = new Date(dash.dataUpdatedAt).getHours();

  return (
    <>
      <PageHeader
        title={`Good ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}${user?.name ? `, ${user.name.split(' ')[0]}` : ''}`}
        subtitle={`Society overview · updated ${fmtTime(d.generatedAt)}`}
        actions={<Button icon="refresh" onClick={() => dash.refetch()} loading={dash.isFetching}>Refresh</Button>}
      />
      <div className="stats">
        <StatTile icon="userCheck" label="Visitors today" value={d.visitorsToday} hint={`${d.visitorsInside} inside now`} onClick={() => nav('/visitors')} />
        <StatTile icon="clock" label="Awaiting approval" tone={d.pendingVisitorApprovals + d.pendingDeliveryApprovals ? 'warning' : 'neutral'}
          value={d.pendingVisitorApprovals + d.pendingDeliveryApprovals} hint={`${plural(d.pendingVisitorApprovals, 'visitor')} · ${plural(d.pendingDeliveryApprovals, 'delivery', 'deliveries')}`} />
        <StatTile icon="package" label="Deliveries today" value={d.deliveriesToday} onClick={() => nav('/deliveries')} />
        <StatTile icon="message" label="Open complaints" tone={d.openComplaints ? 'warning' : 'good'} value={d.openComplaints}
          hint={`${d.inProgressComplaints} in progress`} onClick={() => nav('/complaints')} />
        <StatTile icon="shield" label="Guards on duty" value={`${d.guardsOnDuty} / ${d.activeGuards}`} tone={d.guardsOnDuty ? 'good' : 'critical'} onClick={() => nav('/guards')} />
        <StatTile icon="broom" label="Staff inside" value={d.staffInside} onClick={() => nav('/staff')} />
        <StatTile icon="users" label="Active residents" value={d.activeResidents}
          hint={d.pendingResidentRequests ? `${d.pendingResidentRequests} requests pending` : 'No pending requests'}
          tone={d.pendingResidentRequests ? 'warning' : 'info'} onClick={() => nav('/residents')} />
        <StatTile icon="building" label="Occupancy" value={`${occupancy}%`} hint={`${d.occupiedFlats} of ${d.totalFlats} flats`} onClick={() => nav('/flats')} />
      </div>

      <div className="grid-2">
        <Card title="Visitors, last 14 days" actions={<Button variant="ghost" onClick={() => nav('/reports')}>Reports</Button>}>
          {report.isLoading ? <Spinner /> : report.data ? (
            <>
              <div className="kpis">
                <div><span className="kpi-value">{report.data.total}</span><span className="muted small">visitors</span></div>
                <div><span className="kpi-value">{report.data.entered}</span><span className="muted small">entered</span></div>
                <div><span className="kpi-value">{report.data.invited}</span><span className="muted small">pre-invited</span></div>
              </div>
              <BarChart data={report.data.daily.map((x) => ({ label: x.date, value: x.total }))} />
            </>
          ) : <ErrorState error={report.error} />}
        </Card>

        <div className="stack">
          <Card title="Resident requests" actions={<Button variant="ghost" onClick={() => nav('/residents?status=PENDING')}>View all</Button>} pad={false}>
            {pending.data?.content.length ? (
              <ul className="list">
                {pending.data.content.map((r) => (
                  <li key={r.id} onClick={() => nav('/residents?status=PENDING')} className="clickable">
                    <div><strong>{r.name}</strong><div className="muted small">{r.flat.label} · {r.occupancy === 'OWNER' ? 'Owner' : 'Tenant'}</div></div>
                    <span className="muted small">{fmtRelative(r.createdAt)}</span>
                  </li>
                ))}
              </ul>
            ) : pending.isLoading ? <Spinner /> : <EmptyState icon="check" title="All caught up">No requests waiting.</EmptyState>}
          </Card>
          <Card title="New complaints" actions={<Button variant="ghost" onClick={() => nav('/complaints')}>View all</Button>} pad={false}>
            {complaints.data?.content.length ? (
              <ul className="list">
                {complaints.data.content.map((c) => (
                  <li key={c.id} onClick={() => nav(`/complaints?id=${c.id}`)} className="clickable">
                    <div><strong>{c.title}</strong><div className="muted small">{c.ticketNumber} · {c.flat.label}</div></div>
                    <StatusBadge status={c.status} />
                  </li>
                ))}
              </ul>
            ) : complaints.isLoading ? <Spinner /> : <EmptyState icon="check" title="No open complaints" />}
          </Card>
        </div>
      </div>
    </>
  );
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
