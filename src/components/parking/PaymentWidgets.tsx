import { useState } from 'react';
import { http } from '../../api/client';
import { useAction } from '../../api/hooks';
import {
  MANUAL_METHODS, PARKING_INVALIDATE, PAYMENT_METHOD_LABELS, fmtMoney, fmtPlate, isConflict, useParkingConfig, useParkingQuery, useRefreshParking,
} from '../../api/parkingApi';
import type { Money, ParkingPayment, ParkingQuote, ParkingReceipt, PaymentMethod } from '../../api/types';
import { fmtDateTime, humanize } from '../../format';
import { Button, Drawer, ErrorState, Field, InfoList, Input, Modal, Select, Spinner, enumOptions, fieldErrors } from '../ui';
import { FormError, ReasonModal } from './ParkingForms';
import { ParkingStatusBadge } from './ParkingStatusBadge';

/** Methods the office may record: the society's accepted list (empty = all) ∩ manual methods. Online is never offered. */
function useOfficeMethods(): PaymentMethod[] {
  const config = useParkingConfig();
  const accepted = config.data?.acceptedPaymentMethods ?? [];
  return MANUAL_METHODS.filter((m) => !accepted.length || accepted.includes(m));
}

/**
 * Records a payment taken by the society office. No amount is sent: the server charges its own outstanding amount
 * (a running session keeps accruing until the moment it is saved). Card numbers are never collected.
 */
export function ManualPaymentModal({ sessionId, permitId, label, due, onClose }: {
  sessionId?: string; permitId?: string; label: string; due?: Money | null; onClose: () => void;
}) {
  const refresh = useRefreshParking();
  const methods = useOfficeMethods();
  const [form, setForm] = useState({ method: '' as PaymentMethod | '', reference: '', payerName: '', notes: '', received: true });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const method = form.method || methods[0] || 'CASH';
  const record = useAction(() => http.post<ParkingPayment>('/parking/payments/manual', {
    sessionId, permitId, method, reference: form.reference.trim() || undefined, payerName: form.payerName.trim() || undefined,
    notes: form.notes.trim() || undefined, confirm: form.received,
  }), {
    invalidate: PARKING_INVALIDATE,
    success: (p) => p.status === 'PAID' ? `${fmtMoney(p.amount)} recorded${p.receipt ? ` · receipt ${p.receipt.receiptNumber}` : ''}` : `Pending payment of ${fmtMoney(p.amount)} saved`,
  });
  const err = fieldErrors(record.error);
  return (
    <Modal title="Record payment" onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" loading={record.isPending} onClick={() => record.mutate(undefined, { onSuccess: onClose, onError: (e) => { if (isConflict(e)) refresh(); } })}>
        {form.received ? 'Record payment' : 'Save as pending'}
      </Button>
    </>}>
      <div className="panel flush">
        <InfoList items={[['For', label], ['Amount due now', <strong key="d">{fmtMoney(due)}</strong>]]} />
        <span className="muted small">Calculated by the server. It charges the amount due at the moment you save.</span>
      </div>
      <div className="form-grid top-gap">
        <Field label="Method" error={err.method}>
          <Select value={method} onChange={(e) => set('method', e.target.value as PaymentMethod)} options={enumOptions(methods, PAYMENT_METHOD_LABELS)} />
        </Field>
        <Field label="Reference (optional)" error={err.reference} hint={method === 'CASH' ? 'Cash book or slip number' : 'UPI transaction ID or bank reference. Never a card number.'}>
          <Input maxLength={100} autoComplete="off" value={form.reference} onChange={(e) => set('reference', e.target.value)} />
        </Field>
        <Field label="Paid by (optional)" error={err.payerName}><Input maxLength={80} value={form.payerName} onChange={(e) => set('payerName', e.target.value)} /></Field>
        <Field label="Notes (optional)" error={err.notes}><Input maxLength={200} value={form.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
      </div>
      <label className="check top-gap">
        <input type="checkbox" checked={form.received} onChange={(e) => set('received', e.target.checked)} />
        Money received — confirm now and issue a receipt
      </label>
      {!form.received && <p className="muted small">Saved as pending (for example a bank transfer awaiting reconciliation). Confirm it from Payments when the money arrives.</p>}
      <FormError error={record.error} />
    </Modal>
  );
}

/** Confirms a pending payment (method and reference as actually received). */
export function ConfirmPaymentModal({ payment, onClose }: { payment: ParkingPayment; onClose: () => void }) {
  const methods = useOfficeMethods();
  const [method, setMethod] = useState<PaymentMethod>(payment.method && methods.includes(payment.method) ? payment.method : methods[0] ?? 'CASH');
  const [reference, setReference] = useState(payment.reference ?? '');
  const confirm = useAction(() => http.post<ParkingPayment>(`/parking/payments/${payment.id}/confirm`, { method, reference: reference.trim() || undefined }),
    { invalidate: PARKING_INVALIDATE, success: (p) => `${fmtMoney(p.amount)} confirmed${p.receipt ? ` · receipt ${p.receipt.receiptNumber}` : ''}` });
  const err = fieldErrors(confirm.error);
  return (
    <Modal title="Confirm payment" onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" loading={confirm.isPending} onClick={() => confirm.mutate(undefined, { onSuccess: onClose })}>Confirm {fmtMoney(payment.amount)}</Button>
    </>}>
      <p className="modal-intro muted">{payment.description}{payment.vehicleNumber ? ` · ${fmtPlate(payment.vehicleNumber)}` : ''}. Confirm only once the money has actually been received.</p>
      <div className="form-grid">
        <Field label="Method" error={err.method}><Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} options={enumOptions(methods, PAYMENT_METHOD_LABELS)} /></Field>
        <Field label="Reference" error={err.reference} hint="Never a card number"><Input maxLength={100} autoComplete="off" value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
      </div>
      <FormError error={confirm.error} />
    </Modal>
  );
}

/** A server-computed charge (POST /parking/quotes). Shown as returned; nothing is recalculated here. */
export function QuoteView({ quote }: { quote: ParkingQuote }) {
  return (
    <div className="quote">
      <table className="table compact">
        <tbody>
          {quote.lines.length ? quote.lines.map((l, i) => <tr key={i}><td>{l.label}</td><td className="right">{fmtMoney(l.amount)}</td></tr>)
            : <tr><td className="muted">No chargeable time (free period)</td><td className="right">{fmtMoney(quote.subtotal)}</td></tr>}
          {quote.tax && Number(quote.tax.amount) > 0 && <tr><td>{quote.taxLabel ?? 'Tax'}</td><td className="right">{fmtMoney(quote.tax)}</td></tr>}
          {quote.alreadyPaid && Number(quote.alreadyPaid.amount) > 0 && <tr><td>Already paid</td><td className="right">− {fmtMoney(quote.alreadyPaid)}</td></tr>}
          <tr className="receipt-total"><td>Due now</td><td className="right">{fmtMoney(quote.total)}</td></tr>
        </tbody>
      </table>
      <span className="muted small">Calculated by the server at {fmtDateTime(quote.calculatedAt)} · valid until {fmtDateTime(quote.expiresAt)} · {quote.billableMinutes} billable minutes</span>
    </div>
  );
}

/** Prints only the receipt block (see .print-receipt rules in styles.css). */
export function printReceipt() {
  const done = () => document.body.classList.remove('print-receipt');
  document.body.classList.add('print-receipt');
  window.addEventListener('afterprint', done, { once: true });
  window.print();
  setTimeout(done, 1000);
}

export function ReceiptView({ receipt }: { receipt: ParkingReceipt }) {
  return (
    <div className="receipt">
      <div className="receipt-head">
        <div><strong>{receipt.societyName}</strong><div className="muted small">Parking receipt</div></div>
        <div className="right"><strong>{receipt.receiptNumber}</strong><div className="muted small">{fmtDateTime(receipt.issuedAt)}</div></div>
      </div>
      <InfoList items={[['Vehicle', fmtPlate(receipt.vehicleNumber)], ['Paid by', receipt.payerName], ['Issued by', receipt.issuedBy], ['Issued at', new Date(receipt.issuedAt).toLocaleString('en-IN')]]} />
      <table className="table compact receipt-lines">
        <tbody>
          {receipt.lines.map((l, i) => <tr key={i}><td>{l.label}</td><td className="right">{fmtMoney(l.amount)}</td></tr>)}
          <tr><td>Subtotal</td><td className="right">{fmtMoney(receipt.subtotal)}</td></tr>
          <tr><td>{receipt.taxLabel ?? 'Tax'}</td><td className="right">{fmtMoney(receipt.tax)}</td></tr>
          <tr className="receipt-total"><td>Total</td><td className="right">{fmtMoney(receipt.total)}</td></tr>
        </tbody>
      </table>
    </div>
  );
}

/** Payment details: history, receipt and the office actions the backend allows for its status. */
export function ParkingPaymentDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useParkingQuery<ParkingPayment>(['payments', 'detail', id], `/parking/payments/${id}`);
  const [modal, setModal] = useState<'confirm' | 'fail' | 'refund' | null>(null);
  const fail = useAction((reason: string) => http.post<ParkingPayment>(`/parking/payments/${id}/fail`, { reason }), { invalidate: PARKING_INVALIDATE, success: 'Payment marked as failed' });
  const refund = useAction((reason: string) => http.post<ParkingPayment>(`/parking/payments/${id}/refund`, { reason }), { invalidate: PARKING_INVALIDATE, success: (p) => `${fmtMoney(p.amount)} refunded` });
  if (q.isLoading) return <Drawer title="Payment" onClose={onClose}><Spinner /></Drawer>;
  if (!q.data) return <Drawer title="Payment" onClose={onClose}><ErrorState error={q.error} onRetry={() => q.refetch()} /></Drawer>;
  const p = q.data;
  return (
    <Drawer title={fmtMoney(p.amount)} subtitle={`${p.description ?? humanize(p.purpose)}${p.vehicleNumber ? ` · ${fmtPlate(p.vehicleNumber)}` : ''}`} onClose={onClose}>
      <InfoList items={[
        ['Status', <ParkingStatusBadge key="s" status={p.status} />], ['Method', p.method ? PAYMENT_METHOD_LABELS[p.method] : '—'], ['For', humanize(p.purpose)],
        ['Reference', p.reference], ['Created', fmtDateTime(p.createdAt)], ['Paid', fmtDateTime(p.paidAt)], ['Recorded by', p.recordedBy],
        ['Confirmed by', p.confirmedBy], ['Reason', p.statusReason], ['Payment ID', <code key="id">{p.id.slice(0, 8)}</code>],
      ]} />
      {(p.status === 'PENDING' || p.status === 'PAID') && (
        <div className="panel">
          <div className="row gap-xs wrap">
            {p.status === 'PENDING' && <>
              <Button variant="primary" icon="check" onClick={() => setModal('confirm')}>Confirm received</Button>
              <Button onClick={() => setModal('fail')}>Mark as failed</Button>
            </>}
            {p.status === 'PAID' && <Button variant="danger" onClick={() => setModal('refund')}>Refund</Button>}
          </div>
          <span className="muted small">{p.status === 'PENDING' ? 'Confirm only after the money is in the society account.' : 'Refunds are recorded with a reason and stay in the history.'}</span>
        </div>
      )}
      {p.receipt && <>
        <div className="row between section-head"><h3>Receipt</h3><Button variant="ghost" icon="printer" onClick={printReceipt}>Print</Button></div>
        <ReceiptView receipt={p.receipt} />
      </>}
      <h3>History</h3>
      {p.history.length ? (
        <ul className="timeline">
          {p.history.map((h, i) => (
            <li key={i}>
              <div><strong>{humanize(h.type)}</strong>{h.amount ? ` · ${fmtMoney(h.amount)}` : ''}{h.method ? ` · ${PAYMENT_METHOD_LABELS[h.method]}` : ''}
                <div className="muted small">{fmtDateTime(h.at)}{h.actor ? ` · ${h.actor}` : ''}{h.reason ? ` · ${h.reason}` : ''}</div>
              </div>
              <ParkingStatusBadge status={h.status} />
            </li>
          ))}
        </ul>
      ) : <p className="muted small">No history recorded.</p>}
      {modal === 'confirm' && <ConfirmPaymentModal payment={p} onClose={() => setModal(null)} />}
      {modal === 'fail' && <ReasonModal title="Mark payment as failed" confirm="Mark as failed" danger loading={fail.isPending} error={fail.error}
        intro="Use this when the transfer bounced or the money never arrived." onClose={() => setModal(null)} onConfirm={(r) => fail.mutate(r, { onSuccess: () => setModal(null) })} />}
      {modal === 'refund' && <ReasonModal title={`Refund ${fmtMoney(p.amount)}`} confirm="Refund" danger loading={refund.isPending} error={refund.error}
        intro="Record a refund only after the money has been returned. Revenue reports subtract it." onClose={() => setModal(null)} onConfirm={(r) => refund.mutate(r, { onSuccess: () => setModal(null) })} />}
    </Drawer>
  );
}
