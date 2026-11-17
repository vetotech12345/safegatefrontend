import { useState } from 'react';
import { http } from '../../api/client';
import { useAction } from '../../api/hooks';
import { PARKING_INVALIDATE, REQUEST_TYPE_LABELS, VEHICLE_TYPE_LABELS, fmtMoney, fmtPlate, isConflict, useParkingQuery, useRefreshParking, usagesForRequest } from '../../api/parkingApi';
import type { ParkingRequest } from '../../api/types';
import { fmtDate, fmtDateTime } from '../../format';
import { Button, Drawer, ErrorState, Field, InfoList, Modal, Spinner, Textarea, fieldErrors } from '../ui';
import { FormError, ReasonModal, SlotPicker } from './ParkingForms';
import { ParkingStatusBadge } from './ParkingStatusBadge';
import { QuoteView } from './PaymentWidgets';

// Resident and visitor parking requests: details, approval (with slot choice) and rejection.
export const period = (from?: string | null, until?: string | null) => (from || until ? `${from ? fmtDate(from) : 'now'} – ${until ? fmtDate(until) : 'open-ended'}` : '—');

export function RequestDrawer({ id, onClose, onAct }: { id: string; onClose: () => void; onAct: (r: ParkingRequest, kind: 'approve' | 'reject') => void }) {
  const q = useParkingQuery<ParkingRequest>(['requests', 'detail', id], `/parking/requests/${id}`);
  if (q.isLoading) return <Drawer title="Request" onClose={onClose}><Spinner /></Drawer>;
  if (!q.data) return <Drawer title="Request" onClose={onClose}><ErrorState error={q.error} onRetry={() => q.refetch()} /></Drawer>;
  const r = q.data;
  return (
    <Drawer title={REQUEST_TYPE_LABELS[r.type]} subtitle={`${r.referenceNumber} · ${r.flat.label}${r.requestedBy ? ` · ${r.requestedBy}` : ''}`} onClose={onClose}>
      {r.reason && <p>{r.reason}</p>}
      <InfoList items={[
        ['Status', <ParkingStatusBadge key="s" status={r.status} />], ['Vehicle', `${fmtPlate(r.vehicle?.registrationNumber ?? r.vehicleNumber)}${r.vehicleType ? ` · ${VEHICLE_TYPE_LABELS[r.vehicleType]}` : ''}`],
        ['Period', period(r.validFrom, r.validUntil)], ['Preferred area', r.preferredArea?.name], ['Rate', r.rate ? `${r.rate.name} · ${fmtMoney(r.rate.amount)}` : null],
        ['Requested', fmtDateTime(r.createdAt)], ['Decided', r.decidedAt ? `${fmtDateTime(r.decidedAt)}${r.decidedBy ? ` · ${r.decidedBy}` : ''}${r.autoApproved ? ' (automatic)' : ''}` : null],
        ['Remarks', r.decisionRemarks], ['Assigned slot', r.assignedSlot ? `${r.assignedSlot.number} · ${r.assignedSlot.area.name}` : null],
        ['Permit', r.permit ? <span key="p">{r.permit.permitNumber} <ParkingStatusBadge status={r.permit.status} /></span> : null],
      ]} />
      {r.visitor && <>
        <h3>Visitor</h3>
        <InfoList items={[['Name', r.visitor.name], ['Mobile', r.visitor.mobile], ['Purpose', r.visitor.purpose], ['Expected', `${fmtDateTime(r.visitor.expectedArrival)} – ${fmtDateTime(r.visitor.expectedDeparture)}`],
          ['Visitor record', r.visitor.visitorId ? 'Linked to the visitor log' : 'Not linked']]} />
      </>}
      {r.quote && <><h3>{r.type === 'PAID_PERMIT' ? 'Permit charge (server quote)' : 'Estimated charge (server quote)'}</h3><QuoteView quote={r.quote} /></>}
      {r.status === 'PENDING' && (
        <div className="panel">
          <div className="row gap-xs">
            <Button variant="primary" icon="check" onClick={() => onAct(r, 'approve')}>Approve</Button>
            <Button onClick={() => onAct(r, 'reject')}>Reject</Button>
          </div>
        </div>
      )}
    </Drawer>
  );
}

export function ApproveRequestModal({ request: r, onClose }: { request: ParkingRequest; onClose: () => void }) {
  const refresh = useRefreshParking();
  const [slotId, setSlotId] = useState('');
  const [remarks, setRemarks] = useState('');
  const visitor = r.type === 'VISITOR_SLOT';
  const approve = useAction(() => http.post<ParkingRequest>(`/parking/${visitor ? 'visitor-requests' : 'requests'}/${r.id}/approve`, { slotId: slotId || undefined, remarks: remarks.trim() || undefined }),
    { invalidate: PARKING_INVALIDATE, success: (x) => `${x.referenceNumber} approved${x.assignedSlot ? ` · slot ${x.assignedSlot.number}` : ''}${x.permit ? ` · permit ${x.permit.permitNumber}` : ''}` });
  const err = fieldErrors(approve.error);
  const vehicleType = r.vehicle?.vehicleType ?? r.vehicleType;
  return (
    <Modal title={`Approve ${REQUEST_TYPE_LABELS[r.type].toLowerCase()}`} wide onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" loading={approve.isPending} onClick={() => approve.mutate(undefined, { onSuccess: onClose, onError: (e) => { if (isConflict(e)) refresh(); } })}>Approve</Button>
    </>}>
      <p className="modal-intro muted">{r.referenceNumber} · {r.flat.label} · {fmtPlate(r.vehicle?.registrationNumber ?? r.vehicleNumber)}{vehicleType ? ` (${VEHICLE_TYPE_LABELS[vehicleType].toLowerCase()})` : ''} · {period(r.validFrom, r.validUntil)}</p>
      <div className="form-grid">
        <SlotPicker usages={usagesForRequest(r)} vehicleType={vehicleType} value={slotId} onChange={setSlotId} allowAuto error={err.slotId}
          autoLabel={r.type === 'TEMPORARY_PERMIT' ? 'No slot (permit only)' : 'Auto-select a free slot'}
          autoHint={r.type === 'TEMPORARY_PERMIT' ? 'Optional for a temporary permit.' : r.type === 'PAID_PERMIT' ? 'The server picks a free slot; if none is free the permit is issued without one.' : `The server picks a free suitable slot${r.preferredArea ? `, preferring ${r.preferredArea.name}` : ''}.`} />
      </div>
      <Field label="Remarks for the resident (optional)" error={err.remarks}><Textarea rows={2} maxLength={300} value={remarks} onChange={(e) => setRemarks(e.target.value)} /></Field>
      {r.type === 'PAID_PERMIT' && <p className="muted small top-gap">A pending payment{r.quote ? ` of ${fmtMoney(r.quote.total)}` : ''} is created. The permit becomes active once the payment is confirmed (Payments, or Paid parking → Monthly permits).</p>}
      <FormError error={approve.error} />
    </Modal>
  );
}

export function RejectRequestModal({ request: r, onClose }: { request: ParkingRequest; onClose: () => void }) {
  const refresh = useRefreshParking();
  const visitor = r.type === 'VISITOR_SLOT';
  const reject = useAction((remarks: string) => http.post<ParkingRequest>(`/parking/${visitor ? 'visitor-requests' : 'requests'}/${r.id}/reject`, { remarks }),
    { invalidate: PARKING_INVALIDATE, success: (x) => `${x.referenceNumber} rejected` });
  return <ReasonModal title={`Reject ${r.referenceNumber}`} confirm="Reject" danger field="remarks" label="Reason for the resident" loading={reject.isPending} error={reject.error}
    intro={`${REQUEST_TYPE_LABELS[r.type]} · ${r.flat.label} · ${fmtPlate(r.vehicle?.registrationNumber ?? r.vehicleNumber)}`} onClose={onClose}
    onConfirm={(t) => reject.mutate(t, { onSuccess: onClose, onError: (e) => { if (isConflict(e)) refresh(); } })} />;
}

