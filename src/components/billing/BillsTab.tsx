import { useState, type MouseEvent } from 'react';
import { BILL_FILTER_LABELS, BILL_STATUS_LABELS, PAYMENT_MODE_LABELS, useBills, useRecordPayment } from '../../api/billing';
import { PAYMENT_MODES, type BillFilter, type MaintenanceBill, type PaymentMode } from '../../api/types/billing';
import { useAuth } from '../../auth/AuthContext';
import { fmtDate, fmtMonth, isoDate } from '../../format';
import { fmtMoney, isZeroMoney } from '../../utils/money';
import { can } from '../../utils/permissions';
import {
  Button, Drawer, EmptyState, Field, InfoList, Input, Modal, PagedTable, SearchInput, Select, StatusBadge, Tabs, enumOptions, fieldErrors,
  type Column,
} from '../ui';

const FILTERS: { value: BillFilter | ''; label: string }[] = [
  { value: '', label: 'All' }, ...(['UNPAID', 'PARTIALLY_PAID', 'PAID', 'OVERDUE'] as const).map((s) => ({ value: s, label: BILL_FILTER_LABELS[s] })),
];

export function RecordPaymentModal({ bill, onClose }: { bill: MaintenanceBill; onClose: () => void }) {
  const record = useRecordPayment();
  const [amount, setAmount] = useState(bill.outstanding.amount);
  const [mode, setMode] = useState<PaymentMode>('UPI');
  const [reference, setReference] = useState('');
  const [paidOn, setPaidOn] = useState(() => isoDate(new Date()));
  const err = fieldErrors(record.error);
  const submit = () => record.mutate(
    { bill, request: { amount: amount.trim(), mode, reference: mode === 'CASH' ? null : reference.trim() || null, paidOn } },
    { onSuccess: onClose },
  );
  return (
    <Modal title={`Record payment · ${bill.number}`} onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" loading={record.isPending} onClick={submit}>Record payment</Button>
    </>}>
      <p className="muted">{bill.flat.label} · {fmtMonth(bill.month)} · {fmtMoney(bill.outstanding)} outstanding of {fmtMoney(bill.total)}. Part payments are allowed.</p>
      <div className="form-grid">
        <Field label="Amount (₹)" error={err.amount}><Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount" /></Field>
        <Field label="Paid on" error={err.paidOn}><Input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} aria-label="Paid on" /></Field>
        <Field label="Mode" error={err.mode}>
          <Select value={mode} onChange={(e) => setMode(PAYMENT_MODES.find((m) => m === e.target.value) ?? 'UPI')} options={enumOptions(PAYMENT_MODES, PAYMENT_MODE_LABELS)} aria-label="Mode" />
        </Field>
        {mode !== 'CASH' && (
          <Field label="Reference" error={err.reference} hint="UPI / bank transaction id or cheque number">
            <Input value={reference} maxLength={60} onChange={(e) => setReference(e.target.value)} aria-label="Reference" />
          </Field>
        )}
      </div>
    </Modal>
  );
}

function BillDrawer({ bill, onClose, onPay }: { bill: MaintenanceBill; onClose: () => void; onPay?: () => void }) {
  return (
    <Drawer title={bill.number} subtitle={`${bill.flat.label} · ${fmtMonth(bill.month)} · ${bill.areaSqft} sq ft`} onClose={onClose}>
      <InfoList items={[
        ['Status', <StatusBadge key="s" status={bill.status} label={BILL_STATUS_LABELS[bill.status]} />], ['Due', fmtDate(bill.dueDate)],
        ['Total', fmtMoney(bill.total)], ['Paid', fmtMoney(bill.paid)], ['Outstanding', fmtMoney(bill.outstanding)],
        ['Overdue', bill.overdueDays ? `${bill.overdueDays} days` : null],
      ]} />
      <h3>Charges</h3>
      <InfoList items={bill.lines.map((l) => [l.label, fmtMoney(l.amount)])} />
      <h3>Payments</h3>
      {bill.payments.length ? (
        <InfoList items={bill.payments.map((p) => [`${fmtDate(p.paidOn)} · ${PAYMENT_MODE_LABELS[p.mode]}${p.reference ? ` · ${p.reference}` : ''}`, fmtMoney(p.amount)])} />
      ) : <p className="muted small">No payments yet.</p>}
      {onPay && <Button variant="primary" onClick={onPay}>Record payment</Button>}
    </Drawer>
  );
}

/** Every bill, filtered on the server by month, status (incl. overdue) and flat / bill number. */
export function BillsTab() {
  const { user } = useAuth();
  const [month, setMonth] = useState('');
  const [status, setStatus] = useState<BillFilter | ''>('');
  const [q, setQ] = useState('');
  const { query, setPage } = useBills({ month, status, q });
  const [openId, setOpenId] = useState<string | null>(null);
  const [paying, setPaying] = useState<MaintenanceBill | null>(null);
  const mayCollect = can(user, 'billing.collect');
  const open = query.data?.content.find((b) => b.id === openId) ?? null;
  const payable = (b: MaintenanceBill) => mayCollect && !isZeroMoney(b.outstanding);
  const pay = (b: MaintenanceBill) => (e: MouseEvent) => { e.stopPropagation(); setPaying(b); };

  const columns: Column<MaintenanceBill>[] = [
    { key: 'number', header: 'Bill', render: (b) => <div><strong>{b.number}</strong><div className="muted small">{fmtMonth(b.month)}</div></div> },
    { key: 'flat', header: 'Flat', render: (b) => b.flat.label },
    { key: 'total', header: 'Total', className: 'num', render: (b) => fmtMoney(b.total) },
    { key: 'paid', header: 'Paid', className: 'num', render: (b) => fmtMoney(b.paid) },
    { key: 'outstanding', header: 'Outstanding', className: 'num', render: (b) => <strong>{fmtMoney(b.outstanding)}</strong> },
    {
      key: 'due', header: 'Due', render: (b) => (
        <div>{fmtDate(b.dueDate)}{b.overdueDays > 0 && <div className="small tone-text-critical">{b.overdueDays} days overdue</div>}</div>),
    },
    { key: 'status', header: 'Status', render: (b) => <StatusBadge status={b.status} label={BILL_STATUS_LABELS[b.status]} /> },
    { key: 'actions', header: '', render: (b) => payable(b) && <Button onClick={pay(b)}>Record payment</Button> },
  ];

  return (
    <>
      <div className="toolbar">
        <Tabs value={status} onChange={setStatus} options={FILTERS} />
        <div className="row gap-s grow-end">
          <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month" />
          <SearchInput value={q} onChange={setQ} placeholder="Flat or bill number" />
        </div>
      </div>
      <PagedTable query={query} columns={columns} onPage={setPage} onRowClick={(b) => setOpenId(b.id)}
        empty={<EmptyState icon="receipt" title="No bills here">Generate a month's bills on the Generate tab.</EmptyState>} />
      {open && <BillDrawer bill={open} onClose={() => setOpenId(null)} onPay={payable(open) ? () => setPaying(open) : undefined} />}
      {paying && <RecordPaymentModal bill={paying} onClose={() => setPaying(null)} />}
    </>
  );
}
