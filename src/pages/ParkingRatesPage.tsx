import { useState } from 'react';
import { http } from '../api/client';
import { useAction } from '../api/hooks';
import {
  APPLIES_TO_LABELS, BILLING_LABELS, BILLING_PER, PARKING_INVALIDATE, VEHICLE_TYPE_LABELS, fmtMinutes, fmtMoney, useParkingConfig, useParkingQuery,
  vehicleTypeOptions,
} from '../api/parkingApi';
import type { BillingUnit, ParkingRatePlan, RateAppliesTo } from '../api/types';
import { ParkingRateForm, RatePreviewModal } from '../components/parking/ParkingRateForm';
import { ParkingStatusBadge } from '../components/parking/ParkingStatusBadge';
import { Button, Card, DataTable, EmptyState, ErrorState, PageHeader, Select, Spinner, Tabs, Tag, enumOptions, useConfirm, type Column } from '../components/ui';
import { fmtDate } from '../format';

const UNITS: BillingUnit[] = ['HOURLY', 'DAILY', 'MONTHLY'];
const APPLIES: RateAppliesTo[] = ['VISITOR', 'PUBLIC', 'RESIDENT', 'ALL'];
/** Short audience names for the table (the form keeps the longer ones). */
const APPLIES_SHORT: Record<RateAppliesTo, string> = { VISITOR: 'Visitors', RESIDENT: 'Residents', PUBLIC: 'Non-residents', ALL: 'Everyone' };
const priceNotes = (r: ParkingRatePlan) => [
  r.maxPerDay && `cap ${fmtMoney(r.maxPerDay)}/day`,
  r.taxPercent && Number(r.taxPercent) > 0 && (r.taxLabel ?? `tax ${Number(r.taxPercent)}%`),
].filter(Boolean).join(' · ');

function rateState(r: ParkingRatePlan): { status: string; label: string } {
  if (!r.active) return { status: 'INACTIVE', label: 'Inactive' };
  if (r.effectiveFrom && Date.parse(r.effectiveFrom) > Date.now()) return { status: 'PENDING', label: `From ${fmtDate(r.effectiveFrom)}` };
  if (r.effectiveUntil && Date.parse(r.effectiveUntil) <= Date.now()) return { status: 'EXPIRED', label: 'Ended' };
  return { status: 'ACTIVE', label: 'In effect' };
}

/** Rate plans by vehicle type, area and audience. Only admins change prices; the server applies them. */
export function ParkingRatesPage() {
  const config = useParkingConfig();
  const [show, setShow] = useState<'all' | 'current'>('all');
  const [unit, setUnit] = useState('');
  const [applies, setApplies] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [editing, setEditing] = useState<ParkingRatePlan | 'new' | null>(null);
  const [previewing, setPreviewing] = useState<ParkingRatePlan | null>(null);
  const rates = useParkingQuery<ParkingRatePlan[]>(['rates'], '/parking/rates', {
    includeInactive: show === 'all', billingUnit: unit || undefined, appliesTo: applies || undefined, vehicleType: vehicleType || undefined,
  });
  const { confirm, dialog } = useConfirm();
  const toggle = useAction((r: ParkingRatePlan) => http.patch<ParkingRatePlan>(`/parking/rates/${r.id}`, { active: !r.active }),
    { invalidate: PARKING_INVALIDATE, success: (r) => `${r.name} ${r.active ? 'activated' : 'deactivated'}` });

  // Six columns: each cell carries a main value and a muted second line, so the table fits the content width.
  const columns: Column<ParkingRatePlan>[] = [
    { key: 'n', header: 'Rate plan', render: (r) => (
      <div className="cell-main">
        <strong>{r.name}</strong>
        <div className="muted small clamp-1" title={r.description ?? undefined}>{r.code}{r.description ? ` · ${r.description}` : ''}</div>
      </div>) },
    { key: 'a', header: 'Charged for', render: (r) => (
      <div><Tag>{BILLING_LABELS[r.billingUnit]}</Tag> {APPLIES_SHORT[r.appliesTo]}
        <div className="muted small">{r.vehicleType ? VEHICLE_TYPE_LABELS[r.vehicleType] : 'All vehicles'} · {r.area?.name ?? 'any area'}</div>
      </div>) },
    { key: 'p', header: 'Price', className: 'right', render: (r) => {
      const notes = priceNotes(r);
      return <div><span className="nowrap"><strong>{fmtMoney(r.amount)}</strong><span className="muted small"> / {BILLING_PER[r.billingUnit]}</span></span>
        {notes && <div className="muted small">{notes}</div>}</div>;
    } },
    { key: 't', header: 'Free time & overstay', render: (r) => (
      <div className="small">{r.freeMinutes ? `First ${fmtMinutes(r.freeMinutes)} free` : 'No free time'}
        <div className="muted">{r.gracePeriodMinutes} min grace{r.overstayHourlyRate ? ` · overstay ${fmtMoney(r.overstayHourlyRate)}/h` : ''}</div>
      </div>) },
    { key: 's', header: 'Status', render: (r) => { const st = rateState(r); return (
      <div><ParkingStatusBadge status={st.status} label={st.label} />
        <div className="muted small nowrap">{r.effectiveFrom ? fmtDate(r.effectiveFrom) : '—'} – {r.effectiveUntil ? fmtDate(r.effectiveUntil) : 'no end'}</div>
      </div>); } },
    { key: 'x', header: '', className: 'right', render: (r) => (
      <div className="row gap-xs nowrap" onClick={(e) => e.stopPropagation()}>
        <Button variant="ghost" onClick={() => setPreviewing(r)}>Preview</Button>
        <Button variant="ghost" icon="edit" aria-label={`Edit ${r.name}`} title="Edit" onClick={() => setEditing(r)} />
        <Button variant="ghost" loading={toggle.isPending && toggle.variables?.id === r.id} disabled={toggle.isPending} onClick={async () => (await confirm(
          r.active ? `Deactivate ${r.name}?` : `Activate ${r.name}?`,
          r.active ? 'New sessions and quotes stop using it. Vehicles already inside keep the price they entered with; past charges are unchanged.' : 'New sessions and quotes can use it again from its effective date.',
          { confirm: r.active ? 'Deactivate' : 'Activate', danger: r.active })) && toggle.mutate(r)}>{r.active ? 'Deactivate' : 'Activate'}</Button>
      </div>) },
  ];

  return (
    <>
      <PageHeader title="Parking rates" subtitle={`Hourly, daily and monthly prices by vehicle type, area and who is charged. Currency: ${config.data?.currency ?? '—'}.`}
        actions={<Button variant="primary" icon="plus" onClick={() => setEditing('new')}>New rate</Button>} />
      {config.data && !config.data.paidParkingEnabled && <div className="inline-note card">Paid parking is switched off for this society, so these rates are not charged at the gate until it is turned on (Parking overview → Settings).</div>}
      <Card pad={false}>
        <div className="toolbar">
          <Tabs value={show} onChange={setShow} options={[{ value: 'all', label: 'All rates' }, { value: 'current', label: 'In effect now' }]} />
          <div className="row gap-s wrap grow-end">
            <Select value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="All plans" options={enumOptions(UNITS, BILLING_LABELS)} aria-label="Rate plan" />
            <Select value={applies} onChange={(e) => setApplies(e.target.value)} placeholder="Anyone charged" options={enumOptions(APPLIES, APPLIES_TO_LABELS)} aria-label="Charged to" />
            <Select value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} placeholder="All vehicle types" options={vehicleTypeOptions()} aria-label="Vehicle type" />
          </div>
        </div>
        {rates.isLoading ? <Spinner /> : rates.error ? <ErrorState error={rates.error} onRetry={() => rates.refetch()} /> : (
          <DataTable rows={rates.data ?? []} columns={columns} onRowClick={(r) => setEditing(r)}
            empty={<EmptyState icon="tag" title="No rates here">Add a rate plan for visitor, public or resident parking.</EmptyState>} />
        )}
      </Card>
      <p className="muted small">Rates are never deleted: deactivate a rate or give it an end date. Completed sessions keep the price they were charged, and running sessions keep the rate they started with.</p>
      {editing && <ParkingRateForm rate={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {previewing && <RatePreviewModal rate={previewing} onClose={() => setPreviewing(null)} />}
      {dialog}
    </>
  );
}
