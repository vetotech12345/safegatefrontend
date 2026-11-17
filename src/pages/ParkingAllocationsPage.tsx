import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { http } from '../api/client';
import { useAction } from '../api/hooks';
import {
  ALLOCATION_TYPE_LABELS, PARKING_INVALIDATE, PERMIT_TYPE_LABELS, REQUEST_TYPE_LABELS, VEHICLE_TYPE_LABELS, fmtMoney, fmtPlate,
  useParkingPaged, useParkingQuery, useRefreshParking,
} from '../api/parkingApi';
import type {
  AllocationStatus, AllocationType, Page, ParkingAllocation, ParkingPermit, ParkingRequest, ParkingRequestStatus, ParkingRequestType, PermitStatus, PermitType,
} from '../api/types';
import { FlatPicker } from '../components/FlatPicker';
import { EditAllocationModal, IssuePermitModal, NewAllocationModal, TransferAllocationModal } from '../components/parking/AllocationModals';
import { ReasonModal } from '../components/parking/ParkingForms';
import { ParkingStatusBadge } from '../components/parking/ParkingStatusBadge';
import { ApproveRequestModal, RejectRequestModal, RequestDrawer, period } from '../components/parking/RequestWidgets';
import {
  Button, Card, EmptyState, PageHeader, PagedTable, SearchInput, Select, Tabs, Tag, enumOptions, type Column,
} from '../components/ui';
import { fmtRelative, humanize } from '../format';

type Tab = 'requests' | 'allocations' | 'permits';
const REQUEST_TYPES: ParkingRequestType[] = ['ADDITIONAL_SLOT', 'TEMPORARY_PERMIT', 'PAID_PERMIT', 'VISITOR_SLOT'];
const ALLOCATION_TYPES: AllocationType[] = ['PERMANENT', 'TEMPORARY', 'VISITOR', 'PAID', 'SOCIETY'];
const PERMIT_TYPES: PermitType[] = ['RESIDENT', 'TEMPORARY', 'VISITOR', 'PAID_MONTHLY', 'SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY'];

export function ParkingAllocationsPage() {
  const [params, setParams] = useSearchParams();
  const tab = (['requests', 'allocations', 'permits'].includes(params.get('tab') ?? '') ? params.get('tab') : 'requests') as Tab;
  const pending = useParkingQuery<Page<ParkingRequest>>(['requests', 'pending-count'], '/parking/requests', { status: 'PENDING', size: 1 });
  const [modal, setModal] = useState<'allocate' | 'permit' | null>(null);
  return (
    <>
      <PageHeader title="Allocations & permits" subtitle="Resident slot and permit requests from the app, slot allocations and parking permits. The backend checks every allocation for conflicts."
        actions={<>
          {tab === 'allocations' && <Button variant="primary" icon="plus" onClick={() => setModal('allocate')}>New allocation</Button>}
          {tab === 'permits' && <Button variant="primary" icon="key" onClick={() => setModal('permit')}>Issue permit</Button>}
        </>} />
      <div className="toolbar plain">
        <Tabs value={tab} onChange={(t) => setParams({ tab: t })} options={[
          { value: 'requests', label: 'Requests', count: pending.data?.totalElements }, { value: 'allocations', label: 'Allocations' }, { value: 'permits', label: 'Permits' },
        ]} />
      </div>
      {tab === 'requests' && <RequestsTab />}
      {tab === 'allocations' && <AllocationsTab slotId={params.get('slot')} clearSlot={() => setParams({ tab: 'allocations' })} />}
      {tab === 'permits' && <PermitsTab />}
      {modal === 'allocate' && <NewAllocationModal onClose={() => setModal(null)} />}
      {modal === 'permit' && <IssuePermitModal onClose={() => setModal(null)} />}
    </>
  );
}

// ------------------------------------------------------------------------------------------------ requests
function RequestsTab() {
  const [status, setStatus] = useState<ParkingRequestStatus | ''>('PENDING');
  const [type, setType] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [acting, setActing] = useState<{ r: ParkingRequest; kind: 'approve' | 'reject' } | null>(null);
  const { query, setPage } = useParkingPaged<ParkingRequest>('requests', '/parking/requests', { status: status || undefined, type: type || undefined }, 15);
  const columns: Column<ParkingRequest>[] = [
    { key: 'r', header: 'Request', render: (r) => <div><strong>{REQUEST_TYPE_LABELS[r.type]}</strong><div className="muted small">{r.referenceNumber}</div></div> },
    { key: 'f', header: 'Flat', render: (r) => <div>{r.flat.label}<div className="muted small">{r.requestedBy ?? '—'}</div></div> },
    { key: 'v', header: 'Vehicle', render: (r) => <div className="plate">{fmtPlate(r.vehicle?.registrationNumber ?? r.vehicleNumber)}<div className="muted small">{r.vehicleType ? VEHICLE_TYPE_LABELS[r.vehicleType] : ''}{r.visitor?.name ? ` · ${r.visitor.name}` : ''}</div></div> },
    { key: 'd', header: 'Details', render: (r) => <div className="small">{period(r.validFrom, r.validUntil)}{r.preferredArea && <div className="muted">Prefers {r.preferredArea.name}</div>}{r.rate && <div className="muted">{r.rate.name}{r.quote ? ` · ${fmtMoney(r.quote.total)}` : ''}</div>}</div> },
    { key: 'c', header: 'Requested', render: (r) => fmtRelative(r.createdAt) },
    { key: 's', header: 'Status', render: (r) => <div><ParkingStatusBadge status={r.status} />{r.assignedSlot && <div className="muted small">Slot {r.assignedSlot.number}</div>}</div> },
    { key: 'a', header: '', className: 'right', render: (r) => r.status === 'PENDING' ? (
      <div className="row gap-xs" onClick={(e) => e.stopPropagation()}>
        <Button variant="primary" icon="check" onClick={() => setActing({ r, kind: 'approve' })}>Approve</Button>
        <Button variant="ghost" onClick={() => setActing({ r, kind: 'reject' })}>Reject</Button>
      </div>) : null },
  ];
  return (
    <Card pad={false}>
      <div className="toolbar">
        <Tabs value={status} onChange={setStatus} options={[{ value: 'PENDING', label: 'Pending' }, { value: 'APPROVED', label: 'Approved' }, { value: 'REJECTED', label: 'Rejected' }, { value: '', label: 'All' }]} />
        <Select value={type} onChange={(e) => setType(e.target.value)} placeholder="All request types" options={enumOptions(REQUEST_TYPES, REQUEST_TYPE_LABELS)} aria-label="Request type" />
      </div>
      <PagedTable query={query} columns={columns} onPage={setPage} onRowClick={(r) => setOpenId(r.id)}
        empty={<EmptyState icon="check" title={status === 'PENDING' ? 'No requests waiting' : 'No requests here'}>Residents raise slot and permit requests in the SafeGate app.</EmptyState>} />
      {openId && <RequestDrawer id={openId} onClose={() => setOpenId(null)} onAct={(r, kind) => setActing({ r, kind })} />}
      {acting?.kind === 'approve' && <ApproveRequestModal request={acting.r} onClose={() => setActing(null)} />}
      {acting?.kind === 'reject' && <RejectRequestModal request={acting.r} onClose={() => setActing(null)} />}
    </Card>
  );
}

function AllocationsTab({ slotId, clearSlot }: { slotId: string | null; clearSlot: () => void }) {
  const refresh = useRefreshParking();
  const [status, setStatus] = useState<AllocationStatus | ''>(slotId ? '' : 'ACTIVE');
  const [type, setType] = useState('');
  const [flatId, setFlatId] = useState('');
  const [modal, setModal] = useState<{ a: ParkingAllocation; kind: 'edit' | 'move' | 'suspend' | 'cancel' } | null>(null);
  const { query, setPage } = useParkingPaged<ParkingAllocation>('allocations', '/parking/allocations', {
    status: status || undefined, type: type || undefined, flatId: flatId || undefined, slotId: slotId || undefined,
  }, 15);
  const change = useAction((x: { id: string; status: AllocationStatus; reason?: string }) => http.patch<ParkingAllocation>(`/parking/allocations/${x.id}`, { status: x.status, reason: x.reason || undefined }),
    { invalidate: PARKING_INVALIDATE, success: (a) => `Allocation of ${a.slot.number} ${a.status === 'REVOKED' ? 'cancelled' : a.status === 'SUSPENDED' ? 'suspended' : 'resumed'}` });
  const live = (a: ParkingAllocation) => a.status === 'ACTIVE' || a.status === 'PENDING' || a.status === 'SUSPENDED';
  const columns: Column<ParkingAllocation>[] = [
    { key: 's', header: 'Slot', render: (a) => <div><strong>{a.slot.number}</strong><div className="muted small">{a.slot.area.name}</div></div> },
    { key: 'f', header: 'Flat / vehicle', render: (a) => (
      <div>{a.flat?.label ?? <span className="muted">Society</span>}
        <div className="muted small">{a.vehicle ? <span className="plate">{fmtPlate(a.vehicle.registrationNumber)}</span> : 'Any vehicle'}{a.permit ? ` · ${a.permit.permitNumber}` : ''}</div>
      </div>) },
    { key: 't', header: 'Type', render: (a) => <Tag>{ALLOCATION_TYPE_LABELS[a.allocationType]}</Tag> },
    { key: 'p', header: 'Valid', render: (a) => <div className="small">{period(a.validFrom, a.validUntil)}{a.endReason && <div className="muted clamp-1" title={a.endReason}>{a.endReason}</div>}</div> },
    { key: 'st', header: 'Status', render: (a) => (
      <div><ParkingStatusBadge status={a.status} />
        {a.permit && a.permit.status !== a.status && <div className="muted small nowrap">Permit: {humanize(a.permit.status).toLowerCase()}</div>}
      </div>) },
    { key: 'x', header: '', className: 'right', render: (a) => live(a) ? (
      <div className="row gap-xs nowrap" onClick={(e) => e.stopPropagation()}>
        <Button variant="ghost" onClick={() => setModal({ a, kind: 'move' })}>Reassign</Button>
        <Button variant="ghost" icon="edit" aria-label="Edit allocation" onClick={() => setModal({ a, kind: 'edit' })} />
        {a.status === 'SUSPENDED'
          ? <Button variant="ghost" loading={change.isPending && change.variables?.id === a.id} onClick={() => change.mutate({ id: a.id, status: 'ACTIVE' }, { onError: refresh })}>Resume</Button>
          : a.status === 'ACTIVE' && <Button variant="ghost" onClick={() => setModal({ a, kind: 'suspend' })}>Suspend</Button>}
        <Button variant="ghost" onClick={() => setModal({ a, kind: 'cancel' })}>Cancel</Button>
      </div>) : null },
  ];
  const slotNumber = query.data?.content[0]?.slot.number;
  return (
    <Card pad={false}>
      <div className="toolbar">
        <Tabs value={status} onChange={setStatus} options={[
          { value: 'ACTIVE', label: 'Active' }, { value: 'SUSPENDED', label: 'Suspended' }, { value: 'PENDING', label: 'Pending' },
          { value: 'EXPIRED', label: 'Expired' }, { value: 'REVOKED', label: 'Cancelled' }, { value: '', label: 'History (all)' },
        ]} />
        <div className="row gap-s wrap grow-end">
          {slotId && <button className="tag removable" onClick={clearSlot} title="Clear slot filter">Slot {slotNumber ?? ''} ✕</button>}
          <Select value={type} onChange={(e) => setType(e.target.value)} placeholder="All types" options={enumOptions(ALLOCATION_TYPES, ALLOCATION_TYPE_LABELS)} aria-label="Allocation type" />
          <FlatPicker value={flatId} onChange={setFlatId} placeholder="All flats" />
        </div>
      </div>
      <PagedTable query={query} columns={columns} onPage={setPage} empty={<EmptyState icon="parking" title="No allocations here">Use “New allocation”, or allocate from a slot or a vehicle.</EmptyState>} />
      {modal?.kind === 'edit' && <EditAllocationModal allocation={modal.a} onClose={() => setModal(null)} />}
      {modal?.kind === 'move' && <TransferAllocationModal allocation={modal.a} onClose={() => setModal(null)} />}
      {modal?.kind === 'suspend' && <ReasonModal title={`Suspend allocation of ${modal.a.slot.number}`} confirm="Suspend" optional loading={change.isPending} error={change.error}
        intro="The slot stays held for this flat, but its permit is suspended until you resume it." onClose={() => setModal(null)}
        onConfirm={(r) => change.mutate({ id: modal.a.id, status: 'SUSPENDED', reason: r }, { onSuccess: () => setModal(null), onError: refresh })} />}
      {modal?.kind === 'cancel' && <ReasonModal title={`Cancel allocation of ${modal.a.slot.number}?`} confirm="Cancel allocation" danger loading={change.isPending} error={change.error}
        intro={`${modal.a.flat?.label ?? 'Society'}${modal.a.vehicle ? ` · ${fmtPlate(modal.a.vehicle.registrationNumber)}` : ''}. The slot becomes free and the permit is revoked. The record stays in the history.`}
        onClose={() => setModal(null)} onConfirm={(r) => change.mutate({ id: modal.a.id, status: 'REVOKED', reason: r }, { onSuccess: () => setModal(null), onError: refresh })} />}
    </Card>
  );
}

// ------------------------------------------------------------------------------------------------ permits
function PermitsTab() {
  const [status, setStatus] = useState<PermitStatus | ''>('ACTIVE');
  const [type, setType] = useState('');
  const [q, setQ] = useState('');
  const [revoking, setRevoking] = useState<ParkingPermit | null>(null);
  const { query, setPage } = useParkingPaged<ParkingPermit>('permits', '/parking/permits', { status: status || undefined, type: type || undefined, q: q || undefined }, 15);
  const revoke = useAction((x: { id: string; reason: string }) => http.post<ParkingPermit>(`/parking/permits/${x.id}/revoke`, { reason: x.reason }),
    { invalidate: PARKING_INVALIDATE, success: (p) => `Permit ${p.permitNumber} revoked` });
  const columns: Column<ParkingPermit>[] = [
    { key: 'n', header: 'Permit', render: (p) => <div><strong>{p.permitNumber}</strong><div className="muted small">{PERMIT_TYPE_LABELS[p.type]}</div></div> },
    { key: 'v', header: 'Vehicle', render: (p) => <div className="plate">{fmtPlate(p.vehicleNumber)}<div className="muted small">{p.vehicleType ? VEHICLE_TYPE_LABELS[p.vehicleType] : ''}</div></div> },
    { key: 'h', header: 'Holder', render: (p) => p.holderName ?? '—' },
    { key: 'f', header: 'Flat', render: (p) => p.flat?.label ?? '—' },
    { key: 's', header: 'Slot / area', render: (p) => p.slot ? `${p.slot.number} · ${p.slot.area.name}` : p.area?.name ?? 'Any' },
    { key: 'p', header: 'Valid', render: (p) => <span className="small">{period(p.validFrom, p.validUntil)}</span> },
    { key: 'st', header: 'Status', render: (p) => <div><ParkingStatusBadge status={p.status} />{p.revokeReason && <div className="muted small">{p.revokeReason}</div>}</div> },
    { key: 'a', header: '', className: 'right', render: (p) => ['ACTIVE', 'PENDING_PAYMENT', 'SUSPENDED'].includes(p.status)
      ? <Button variant="ghost" onClick={(e) => { e.stopPropagation(); setRevoking(p); }}>Revoke</Button> : null },
  ];
  return (
    <Card pad={false}>
      <div className="toolbar">
        <Tabs value={status} onChange={setStatus} options={[
          { value: 'ACTIVE', label: 'Active' }, { value: 'PENDING_PAYMENT', label: 'Awaiting payment' }, { value: 'SUSPENDED', label: 'Suspended' },
          { value: 'EXPIRED', label: 'Expired' }, { value: 'REVOKED', label: 'Revoked' }, { value: '', label: 'All' },
        ]} />
        <div className="row gap-s wrap grow-end">
          <Select value={type} onChange={(e) => setType(e.target.value)} placeholder="All permit types" options={enumOptions(PERMIT_TYPES, PERMIT_TYPE_LABELS)} aria-label="Permit type" />
          <SearchInput value={q} onChange={setQ} placeholder="Permit, vehicle or holder" />
        </div>
      </div>
      <PagedTable query={query} columns={columns} onPage={setPage} empty={<EmptyState icon="key" title="No permits here" />} />
      {revoking && <ReasonModal title={`Revoke permit ${revoking.permitNumber}?`} confirm="Revoke permit" danger loading={revoke.isPending} error={revoke.error}
        intro={`${fmtPlate(revoking.vehicleNumber)}${revoking.flat ? ` · ${revoking.flat.label}` : ''}. Any slot allocated with it is released; a pending payment for it is closed.`}
        onClose={() => setRevoking(null)} onConfirm={(r) => revoke.mutate({ id: revoking.id, reason: r }, { onSuccess: () => setRevoking(null) })} />}
    </Card>
  );
}
