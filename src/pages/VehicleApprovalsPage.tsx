import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { http } from '../api/client';
import { useAction } from '../api/hooks';
import { CATEGORY_LABELS, LIVE_REFRESH_MS, PARKING_INVALIDATE, VEHICLE_TYPE_LABELS, fmtPlate, makeModel, useParkingPaged, useRefreshParking } from '../api/parkingApi';
import type { RegistrationStatus, Vehicle } from '../api/types';
import { ReasonModal } from '../components/parking/ParkingForms';
import { ParkingStatusBadge } from '../components/parking/ParkingStatusBadge';
import { VehicleDetailsDrawer } from '../components/parking/VehicleDetailsDrawer';
import { Button, Card, EmptyState, PageHeader, PagedTable, SearchInput, Select, Tabs, Tag, type Column } from '../components/ui';
import { fmtDateTime, fmtRelative } from '../format';

type View = 'PENDING' | 'HISTORY';
const DECISIONS: { value: RegistrationStatus; label: string }[] = [
  { value: 'APPROVED', label: 'Approved' }, { value: 'REJECTED', label: 'Rejected' }, { value: 'SUSPENDED', label: 'Suspended' },
];

/** Society-office review of vehicles residents registered in the app. The backend is the authority for every decision. */
export function VehicleApprovalsPage() {
  const nav = useNavigate();
  const [view, setView] = useState<View>('PENDING');
  const [decision, setDecision] = useState<RegistrationStatus>('APPROVED');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<{ v: Vehicle; kind: 'approve' | 'reject' } | null>(null);
  const refresh = useRefreshParking();
  const pending = useParkingPaged<Vehicle>('vehicles', '/vehicles', { status: 'PENDING', sort: 'updatedAt,asc', q: q || undefined }, 15,
    { refetchInterval: LIVE_REFRESH_MS });
  const history = useParkingPaged<Vehicle>('vehicles', '/vehicles', { status: decision, sort: 'updatedAt,desc', q: q || undefined }, 15,
    { enabled: view === 'HISTORY' });
  const approve = useAction((x: { id: string; remarks: string }) => http.post<Vehicle>(`/vehicles/${x.id}/approve`, { remarks: x.remarks || undefined }),
    { invalidate: PARKING_INVALIDATE, success: (v) => `${fmtPlate(v.registrationNumber)} approved. The resident sees it in the app.` });
  const reject = useAction((x: { id: string; remarks: string }) => http.post<Vehicle>(`/vehicles/${x.id}/reject`, { remarks: x.remarks }),
    { invalidate: PARKING_INVALIDATE, success: (v) => `${fmtPlate(v.registrationNumber)} rejected. The resident can correct and resubmit it.` });
  const busy = approve.isPending || reject.isPending;

  const vehicleCell = (v: Vehicle) => <div><strong className="plate">{fmtPlate(v.registrationNumber)}</strong>
    <div className="muted small">{VEHICLE_TYPE_LABELS[v.vehicleType]}{makeModel(v) ? ` · ${makeModel(v)}` : ''}{v.color ? ` · ${v.color}` : ''}</div></div>;
  const pendingColumns: Column<Vehicle>[] = [
    { key: 'v', header: 'Vehicle', render: vehicleCell },
    { key: 'f', header: 'Flat / owner', render: (v) => <div>{v.flat?.label ?? '—'}<div className="muted small">{v.ownerName ?? CATEGORY_LABELS[v.category]}</div></div> },
    { key: 'w', header: 'Waiting', render: (v) => {
      const hours = v.registration.submittedAt ? (Date.now() - Date.parse(v.registration.submittedAt)) / 36e5 : 0;
      return <div>{fmtRelative(v.registration.submittedAt)}{hours > 48 && <div className="small text-warning">Over 2 days</div>}</div>;
    } },
    { key: 'r', header: 'Previous decision', render: (v) => v.registration.remarks ? <span className="muted small">{v.registration.remarks}</span> : <span className="muted">First request</span> },
    { key: 'a', header: '', className: 'right', render: (v) => (
      <div className="row gap-xs" onClick={(e) => e.stopPropagation()}>
        <Button variant="primary" icon="check" disabled={busy} onClick={() => setDeciding({ v, kind: 'approve' })}>Approve</Button>
        <Button variant="ghost" disabled={busy} onClick={() => setDeciding({ v, kind: 'reject' })}>Reject</Button>
      </div>) },
  ];
  const historyColumns: Column<Vehicle>[] = [
    { key: 'v', header: 'Vehicle', render: vehicleCell },
    { key: 'f', header: 'Flat / owner', render: (v) => <div>{v.flat?.label ?? '—'}<div className="muted small">{v.ownerName ?? CATEGORY_LABELS[v.category]}</div></div> },
    { key: 'd', header: 'Decision', render: (v) => <ParkingStatusBadge status={v.registration.status} /> },
    { key: 'b', header: 'Reviewed', render: (v) => <div>{fmtDateTime(v.registration.reviewedAt)}<div className="muted small">{v.registration.reviewedBy ?? '—'}</div></div> },
    { key: 'm', header: 'Remarks', render: (v) => <span className="small">{v.registration.remarks ?? '—'}</span> },
    { key: 'c', header: 'Category', render: (v) => <Tag>{CATEGORY_LABELS[v.category]}</Tag> },
  ];
  const pendingCount = pending.query.data?.totalElements;

  return (
    <>
      <PageHeader title="Vehicle approvals" subtitle="Residents register vehicles in the SafeGate app; check the details and approve or reject. Approval does not allocate a slot or open the gate by itself."
        actions={<Button icon="car" onClick={() => nav('/vehicles')}>All vehicles</Button>} />
      <Card pad={false}>
        <div className="toolbar">
          <Tabs value={view} onChange={setView} options={[{ value: 'PENDING', label: 'Pending', count: pendingCount }, { value: 'HISTORY', label: 'Decisions' }]} />
          <div className="row gap-s grow-end">
            {view === 'HISTORY' && <Select value={decision} onChange={(e) => setDecision(e.target.value as RegistrationStatus)} options={DECISIONS} aria-label="Decision" />}
            <SearchInput value={q} onChange={setQ} placeholder="Number, make, model or owner" />
          </div>
        </div>
        {view === 'PENDING'
          ? <PagedTable query={pending.query} columns={pendingColumns} onPage={pending.setPage} onRowClick={(v) => setOpenId(v.id)}
            empty={<EmptyState icon="check" title="All caught up">No vehicles are waiting for approval.</EmptyState>} />
          : <PagedTable query={history.query} columns={historyColumns} onPage={history.setPage} onRowClick={(v) => setOpenId(v.id)}
            empty={<EmptyState icon="history" title="No decisions here" />} />}
      </Card>
      {view === 'HISTORY' && <p className="muted small">Shows each vehicle's latest decision. The full review trail of a vehicle is in the audit log (VEHICLE_* actions).</p>}
      {openId && <VehicleDetailsDrawer id={openId} onClose={() => setOpenId(null)} />}
      {deciding?.kind === 'approve' && <ReasonModal title={`Approve ${fmtPlate(deciding.v.registrationNumber)}`} confirm="Approve" optional field="remarks" label="Remarks"
        intro={<>{deciding.v.flat?.label ?? 'No flat'}{deciding.v.ownerName ? ` · ${deciding.v.ownerName}` : ''} · {VEHICLE_TYPE_LABELS[deciding.v.vehicleType]}{makeModel(deciding.v) ? ` · ${makeModel(deciding.v)}` : ''}.</>}
        loading={approve.isPending} error={approve.error} onClose={() => setDeciding(null)}
        onConfirm={(t) => approve.mutate({ id: deciding.v.id, remarks: t }, { onSuccess: () => setDeciding(null), onError: refresh })} />}
      {deciding?.kind === 'reject' && <ReasonModal title={`Reject ${fmtPlate(deciding.v.registrationNumber)}`} confirm="Reject" danger field="remarks" label="Reason for the resident"
        placeholder="e.g. The number does not match the RC copy." loading={reject.isPending} error={reject.error} onClose={() => setDeciding(null)}
        onConfirm={(t) => reject.mutate({ id: deciding.v.id, remarks: t }, { onSuccess: () => setDeciding(null), onError: refresh })} />}
    </>
  );
}
