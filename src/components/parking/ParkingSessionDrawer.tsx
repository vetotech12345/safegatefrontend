import { useState } from 'react';
import { http } from '../../api/client';
import { useAction } from '../../api/hooks';
import {
  BILLING_PER, CATEGORY_LABELS, LIVE_REFRESH_MS, PARKING_INVALIDATE, PAYMENT_METHOD_LABELS, VEHICLE_TYPE_LABELS, fmtElapsed, fmtMoney, fmtPlate,
  isZeroMoney, makeModel, useParkingQuery,
} from '../../api/parkingApi';
import type { Page, ParkingPayment, ParkingQuote, ParkingSession } from '../../api/types';
import { fmtDateTime } from '../../format';
import { Timeline } from '../Timeline';
import { Button, Drawer, ErrorState, InfoList, Spinner } from '../ui';
import { ReasonModal } from './ParkingForms';
import { ParkingStatusBadge, SessionStatusBadge } from './ParkingStatusBadge';
import { ConfirmPaymentModal, ManualPaymentModal, QuoteView } from './PaymentWidgets';

/** One vehicle's stay: entry, exit, slot, charges (server-calculated), payments and timeline. */
export function ParkingSessionDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useParkingQuery<ParkingSession>(['sessions', 'detail', id], `/parking/sessions/${id}`, undefined, { refetchInterval: LIVE_REFRESH_MS });
  const payments = useParkingQuery<Page<ParkingPayment>>(['payments', 'session', id], '/parking/payments', { sessionId: id, size: 20 });
  const [quote, setQuote] = useState<ParkingQuote | null>(null);
  const [modal, setModal] = useState<'pay' | 'confirm' | 'waive' | 'cancel' | null>(null);
  const getQuote = useAction(() => http.post<ParkingQuote>('/parking/quotes', { sessionId: id }), { invalidate: [] });
  const waive = useAction((reason: string) => http.post<ParkingPayment>('/parking/payments/waivers', { sessionId: id, reason }),
    { invalidate: PARKING_INVALIDATE, success: (p) => `${fmtMoney(p.amount)} waived` });
  const cancel = useAction((reason: string) => http.post<ParkingSession>(`/parking/sessions/${id}/cancel`, { reason }),
    { invalidate: PARKING_INVALIDATE, success: (s) => `Entry of ${fmtPlate(s.vehicleNumber)} cancelled` });

  if (q.isLoading) return <Drawer title="Parking session" onClose={onClose}><Spinner /></Drawer>;
  if (!q.data) return <Drawer title="Parking session" onClose={onClose}><ErrorState error={q.error} onRetry={() => q.refetch()} /></Drawer>;
  const s = q.data;
  const c = s.charges;
  const inside = s.status === 'ACTIVE' || s.status === 'OVERSTAY';
  const owes = !!c && !isZeroMoney(c.outstanding);
  const pending = payments.data?.content.find((p) => p.status === 'PENDING');

  return (
    <Drawer title={fmtPlate(s.vehicleNumber)} subtitle={`${CATEGORY_LABELS[s.category]} · ${VEHICLE_TYPE_LABELS[s.vehicleType]}${s.flat ? ` · ${s.flat.label}` : ''}`} onClose={onClose}>
      <InfoList items={[
        ['Status', <SessionStatusBadge key="s" status={s.status} />], ['Slot', s.slot ? `${s.slot.number} · ${s.slot.area.name}` : 'No slot assigned'],
        ['Entry', `${fmtDateTime(s.entryAt)}${s.entryGate ? ` · ${s.entryGate.name}` : ''}`],
        ['Exit', s.exitAt ? `${fmtDateTime(s.exitAt)}${s.exitGate ? ` · ${s.exitGate.name}` : ''}` : inside ? 'Still inside' : '—'],
        ['Duration', fmtElapsed(s.entryAt, s.exitAt)], ['Allowed until', s.validUntil ? fmtDateTime(s.validUntil) : null],
        ['Visitor', s.visitorName], ['Vehicle', s.vehicle ? makeModel(s.vehicle) : 'Not registered'], ['Permit', s.permit?.permitNumber],
        ['Recorded by', s.recordedBy],
      ]} />
      {s.emergencyOverride && <div className="alert top-gap">Emergency entry without authorisation{s.overrideReason ? `: ${s.overrideReason}` : ''}</div>}

      {c && <>
        <h3>Charges</h3>
        <div className="panel flush">
          <InfoList items={[
            ['Rate', c.rate ? `${c.rate.name} · ${fmtMoney(c.rate.amount)} per ${BILLING_PER[c.rate.billingUnit]}` : '—'],
            [s.exitAt ? 'Final charge' : 'Charge so far', fmtMoney(c.final ?? c.estimated)], ['Paid', fmtMoney(c.paid)],
            ['Outstanding', <strong key="o">{fmtMoney(c.outstanding)}</strong>], ['Payment', <ParkingStatusBadge key="p" status={c.paymentStatus} />],
          ]} />
          {s.exitBlockedReason && <span className="small text-warning">{s.exitBlockedReason}</span>}
          <div className="row gap-xs wrap">
            {inside && <Button icon="refresh" loading={getQuote.isPending} onClick={() => getQuote.mutate(undefined, { onSuccess: setQuote })}>Current fee</Button>}
            {owes && !pending && <Button variant="primary" icon="wallet" onClick={() => setModal('pay')}>Record payment</Button>}
            {pending && <Button variant="primary" icon="check" onClick={() => setModal('confirm')}>Confirm pending {fmtMoney(pending.amount)}</Button>}
            {owes && <Button variant="ghost" onClick={() => setModal('waive')}>Waive</Button>}
          </div>
          <span className="muted small">Amounts come from the server. The society office cannot change a charge, only record, confirm, refund or waive it.</span>
        </div>
        {quote && <QuoteView quote={quote} />}
      </>}

      {payments.data && payments.data.content.length > 0 && <>
        <h3>Payments</h3>
        <ul className="timeline">
          {payments.data.content.map((p) => (
            <li key={p.id}>
              <div><strong>{fmtMoney(p.amount)}</strong>{p.method ? ` · ${PAYMENT_METHOD_LABELS[p.method]}` : ''}
                <div className="muted small">{fmtDateTime(p.paidAt ?? p.createdAt)}{p.receipt ? ` · receipt ${p.receipt.receiptNumber}` : ''}{p.statusReason ? ` · ${p.statusReason}` : ''}</div>
              </div>
              <ParkingStatusBadge status={p.status} />
            </li>
          ))}
        </ul>
      </>}

      {inside && (
        <div className="panel">
          <span className="small">Guards record exits in the SafeGate app. If this entry was recorded by mistake, cancel it; it stays in the history as cancelled.</span>
          <div><Button variant="ghost" icon="x" onClick={() => setModal('cancel')}>Cancel wrong entry</Button></div>
        </div>
      )}
      <h3>Timeline</h3>
      <Timeline events={s.history} />

      {modal === 'pay' && <ManualPaymentModal sessionId={s.id} label={`Parking ${fmtPlate(s.vehicleNumber)}${s.slot ? ` · ${s.slot.number}` : ''}`} due={c?.outstanding} onClose={() => setModal(null)} />}
      {modal === 'confirm' && pending && <ConfirmPaymentModal payment={pending} onClose={() => setModal(null)} />}
      {modal === 'waive' && <ReasonModal title={`Waive ${fmtMoney(c?.outstanding)}`} confirm="Waive charge" loading={waive.isPending} error={waive.error}
        intro="The outstanding charge is written off as an adjustment, with your name and the reason in the audit log." onClose={() => setModal(null)}
        onConfirm={(r) => waive.mutate(r, { onSuccess: () => setModal(null) })} />}
      {modal === 'cancel' && <ReasonModal title={`Cancel the entry of ${fmtPlate(s.vehicleNumber)}?`} confirm="Cancel entry" danger loading={cancel.isPending} error={cancel.error}
        intro="Use this only to correct a wrong entry (for example a mistyped number). The vehicle is then no longer counted as inside." onClose={() => setModal(null)}
        onConfirm={(r) => cancel.mutate(r, { onSuccess: () => setModal(null) })} />}
    </Drawer>
  );
}
