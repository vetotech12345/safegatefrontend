import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { http } from '../api/client';
import { useAction } from '../api/hooks';
import {
  CATEGORY_LABELS, PARKING_INVALIDATE, SOCIETY_CATEGORIES, VEHICLE_TYPE_LABELS, categoryOptions, fmtPlate, makeModel, useParkingPaged,
  useParkingQuery, useRefreshParking,
} from '../api/parkingApi';
import type { ParkingOverview, RegistrationStatus, Vehicle, VehicleCategory } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { FlatPicker } from '../components/FlatPicker';
import { ReasonModal } from '../components/parking/ParkingForms';
import { ParkingStatusBadge } from '../components/parking/ParkingStatusBadge';
import { VehicleDetailsDrawer, VehicleFormModal } from '../components/parking/VehicleDetailsDrawer';
import {
  Button, Card, EmptyState, PageHeader, PagedTable, SearchInput, Select, StatTile, Tabs, Tag, enumOptions, type Column,
} from '../components/ui';
import { fmtRelative } from '../format';

type Group = '' | 'RESIDENT' | 'VISITOR' | 'PAID' | 'SOCIETY_GROUP';
const GROUPS: { value: Group; label: string }[] = [
  { value: '', label: 'All' }, { value: 'RESIDENT', label: 'Residents' }, { value: 'VISITOR', label: 'Visitors' },
  { value: 'SOCIETY_GROUP', label: 'Society & staff' }, { value: 'PAID', label: 'Paid parking' },
];
const STATUSES: RegistrationStatus[] = ['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED', 'NOT_SUBMITTED'];
const STATUS_LABELS: Record<string, string> = { PENDING: 'Pending approval', NOT_SUBMITTED: 'Not submitted' };

export function VehiclesPage() {
  const nav = useNavigate();
  const { societies, societyId } = useAuth();
  const [params, setParams] = useSearchParams();
  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };
  const categoryParam = (params.get('category') ?? '') as VehicleCategory | '';
  const group: Group = categoryParam && SOCIETY_CATEGORIES.includes(categoryParam) ? 'SOCIETY_GROUP' : (categoryParam as Group);
  const status = params.get('status') ?? '';
  const openId = params.get('id');
  const [q, setQ] = useState('');
  const [flatId, setFlatId] = useState('');
  const [active, setActive] = useState('true');
  const [adding, setAdding] = useState(false);
  const [deciding, setDeciding] = useState<{ v: Vehicle; kind: 'approve' | 'reject' } | null>(null);
  const refresh = useRefreshParking();
  const overview = useParkingQuery<ParkingOverview>(['reports', 'overview'], '/parking/reports/overview');
  const { query, setPage } = useParkingPaged<Vehicle>('vehicles', '/vehicles', {
    category: categoryParam || undefined, status: status || undefined, flatId: group === 'RESIDENT' && flatId ? flatId : undefined,
    active: active === '' ? undefined : active, q: q || undefined,
  }, 15);
  const approve = useAction((x: { id: string; remarks: string }) => http.post<Vehicle>(`/vehicles/${x.id}/approve`, { remarks: x.remarks || undefined }),
    { invalidate: PARKING_INVALIDATE, success: (v) => `${fmtPlate(v.registrationNumber)} approved` });
  const reject = useAction((x: { id: string; remarks: string }) => http.post<Vehicle>(`/vehicles/${x.id}/reject`, { remarks: x.remarks }),
    { invalidate: PARKING_INVALIDATE, success: (v) => `${fmtPlate(v.registrationNumber)} rejected` });
  const society = societies.find((s) => s.societyId === societyId)?.societyName;

  const columns: Column<Vehicle>[] = [
    { key: 'v', header: 'Vehicle', render: (v) => <div><strong className="plate">{fmtPlate(v.registrationNumber)}</strong><div className="muted small">{[makeModel(v), v.color].filter(Boolean).join(' · ') || '—'}</div></div> },
    { key: 't', header: 'Type', render: (v) => VEHICLE_TYPE_LABELS[v.vehicleType] },
    { key: 'c', header: 'Category', render: (v) => <Tag>{CATEGORY_LABELS[v.category]}</Tag> },
    { key: 'o', header: 'Owner / flat', render: (v) => <div>{v.flat?.label ?? <span className="muted">No flat</span>}{v.ownerName && <div className="muted small">{v.ownerName}</div>}</div> },
    { key: 's', header: 'Registration', render: (v) => <div><ParkingStatusBadge status={v.registration.status} />{!v.active && <div className="muted small">Inactive</div>}
      {v.registration.status === 'PENDING' && v.registration.submittedAt && <div className="muted small">sent {fmtRelative(v.registration.submittedAt)}</div>}</div> },
    { key: 'p', header: 'Parking slot', render: (v) => v.assignedSlot ? <div>{v.assignedSlot.number}<div className="muted small">{v.assignedSlot.area.name}{v.activePermit ? ` · ${v.activePermit.permitNumber}` : ''}</div></div> : <span className="muted">—</span> },
    { key: 'a', header: '', className: 'right', render: (v) => (
      <div className="row gap-xs" onClick={(e) => e.stopPropagation()}>
        {v.registration.status === 'PENDING' ? <>
          <Button variant="primary" icon="check" onClick={() => setDeciding({ v, kind: 'approve' })}>Approve</Button>
          <Button variant="ghost" onClick={() => setDeciding({ v, kind: 'reject' })}>Reject</Button>
        </> : <Button variant="ghost" onClick={() => update({ id: v.id })}>View</Button>}
      </div>) },
  ];

  const o = overview.data;
  return (
    <>
      <PageHeader title="Vehicles" subtitle={`Resident, visitor, society, staff, service and paid-parking vehicles registered${society ? ` at ${society}` : ''}.`}
        actions={<>
          <Button icon="clipboard" onClick={() => nav('/vehicles/approvals')}>Approvals{o?.pendingVehicles ? ` (${o.pendingVehicles})` : ''}</Button>
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Add vehicle</Button>
        </>} />
      <div className="stats">
        <StatTile icon="car" label="Registered (approved)" value={o?.registeredVehicles ?? '—'} />
        <StatTile icon="clipboard" label="Awaiting approval" value={o?.pendingVehicles ?? '—'} tone={o?.pendingVehicles ? 'warning' : 'good'} onClick={() => nav('/vehicles/approvals')} />
        <StatTile icon="activity" label="Inside now" value={o?.vehiclesInside ?? '—'} onClick={() => nav('/parking/movements')} />
        <StatTile icon="key" label="Active permits" value={o?.activePermits ?? '—'} onClick={() => nav('/parking/allocations?tab=permits')} />
      </div>
      <Card pad={false}>
        <div className="toolbar">
          <Tabs value={group} onChange={(g) => update({ category: g === 'SOCIETY_GROUP' ? 'SOCIETY' : g, id: '' })} options={GROUPS} />
          <div className="row gap-s wrap grow-end">
            {group === 'SOCIETY_GROUP' && (
              <Select value={categoryParam} onChange={(e) => update({ category: e.target.value })} options={categoryOptions(SOCIETY_CATEGORIES)} aria-label="Society vehicle category" />
            )}
            <Select value={status} onChange={(e) => update({ status: e.target.value })} placeholder="All statuses" options={enumOptions(STATUSES, STATUS_LABELS)} aria-label="Registration status" />
            {group === 'RESIDENT' && <FlatPicker value={flatId} onChange={setFlatId} placeholder="All flats" />}
            <Select value={active} onChange={(e) => setActive(e.target.value)} options={[{ value: 'true', label: 'Active records' }, { value: 'false', label: 'Inactive records' }]} placeholder="Active and inactive" aria-label="Record state" />
            <SearchInput value={q} onChange={setQ} placeholder="Number, make, model or owner" />
          </div>
        </div>
        <PagedTable query={query} columns={columns} onPage={setPage} onRowClick={(v) => update({ id: v.id })}
          empty={<EmptyState icon="car" title="No vehicles found">{q ? 'Try a different search.' : group === 'SOCIETY_GROUP' ? 'Register the society van, staff and service vehicles with “Add vehicle”.' : 'Residents register vehicles in the SafeGate app.'}</EmptyState>} />
      </Card>
      {adding && <VehicleFormModal defaultCategory={group === 'SOCIETY_GROUP' ? (categoryParam || 'SOCIETY') as VehicleCategory : (group || 'RESIDENT') as VehicleCategory}
        onClose={() => setAdding(false)} onSaved={(v) => update({ id: v.id })} />}
      {openId && <VehicleDetailsDrawer id={openId} onClose={() => update({ id: '' })} />}
      {deciding?.kind === 'approve' && <ReasonModal title={`Approve ${fmtPlate(deciding.v.registrationNumber)}`} confirm="Approve" optional field="remarks" label="Remarks"
        intro={<>{deciding.v.flat?.label ?? 'No flat'}{deciding.v.ownerName ? ` · ${deciding.v.ownerName}` : ''} · {VEHICLE_TYPE_LABELS[deciding.v.vehicleType]}{makeModel(deciding.v) ? ` · ${makeModel(deciding.v)}` : ''}. The resident is notified in the app.</>}
        loading={approve.isPending} error={approve.error} onClose={() => setDeciding(null)}
        onConfirm={(t) => approve.mutate({ id: deciding.v.id, remarks: t }, { onSuccess: () => setDeciding(null), onError: refresh })} />}
      {deciding?.kind === 'reject' && <ReasonModal title={`Reject ${fmtPlate(deciding.v.registrationNumber)}`} confirm="Reject" danger field="remarks" label="Reason for the resident"
        placeholder="e.g. The RC copy is unreadable. Please upload a clear photo." loading={reject.isPending} error={reject.error} onClose={() => setDeciding(null)}
        onConfirm={(t) => reject.mutate({ id: deciding.v.id, remarks: t }, { onSuccess: () => setDeciding(null), onError: refresh })} />}
    </>
  );
}
