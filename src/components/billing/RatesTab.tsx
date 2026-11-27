import { useState } from 'react';
import { useBillingConfig, useSaveBillingConfig } from '../../api/billing';
import type { BillingConfig } from '../../api/types/billing';
import { useAuth } from '../../auth/AuthContext';
import { fmtDateTime } from '../../format';
import { can } from '../../utils/permissions';
import { Button, ErrorState, Field, Input, Spinner, fieldErrors } from '../ui';

interface Form { rate: string; charges: { key: number; name: string; amount: string }[]; dueDay: string }
const toForm = (c: BillingConfig): Form => ({
  rate: c.ratePerSqft.amount, charges: c.fixedCharges.map((f, i) => ({ key: i, name: f.name, amount: f.amount.amount })), dueDay: String(c.dueDay),
});

function RatesForm({ config }: { config: BillingConfig }) {
  const { user } = useAuth();
  const save = useSaveBillingConfig();
  const [form, setForm] = useState(() => toForm(config));
  const [nextKey, setNextKey] = useState(config.fixedCharges.length);
  const err = fieldErrors(save.error);
  const editable = can(user, 'billing.configure');
  const setCharge = (key: number, patch: Partial<{ name: string; amount: string }>) =>
    setForm((f) => ({ ...f, charges: f.charges.map((c) => (c.key === key ? { ...c, ...patch } : c)) }));
  const addCharge = () => {
    setForm((f) => ({ ...f, charges: [...f.charges, { key: nextKey, name: '', amount: '' }] }));
    setNextKey((k) => k + 1);
  };
  const submit = () => save.mutate({
    ratePerSqft: form.rate.trim(),
    fixedCharges: form.charges.map((c) => ({ name: c.name.trim(), amount: c.amount.trim() })),
    dueDay: /^\d+$/.test(form.dueDay.trim()) ? Number(form.dueDay) : Number.NaN,
  });

  return (
    <div className="card-body stack">
      <p className="muted">Each flat's monthly bill = its area × the rate per sq ft, plus every fixed charge. Changes apply to bills generated after saving.</p>
      <div className="form-grid">
        <Field label="Rate per sq ft (₹)" error={err.ratePerSqft}><Input inputMode="decimal" value={form.rate} disabled={!editable} onChange={(e) => setForm({ ...form, rate: e.target.value })} aria-label="Rate per sq ft" /></Field>
        <Field label="Due on day of month" error={err.dueDay} hint="1–28"><Input type="number" min={1} max={28} value={form.dueDay} disabled={!editable} onChange={(e) => setForm({ ...form, dueDay: e.target.value })} aria-label="Due day" /></Field>
      </div>
      <fieldset className="fixed-charges">
        <legend className="field-label">Fixed charges per flat</legend>
        {form.charges.map((c, i) => (
          <div key={c.key} className="row gap-s">
            <Field label="Name" error={err[`fixedCharges[${i}].name`]}><Input value={c.name} maxLength={40} disabled={!editable} onChange={(e) => setCharge(c.key, { name: e.target.value })} aria-label={`Charge ${i + 1} name`} /></Field>
            <Field label="Amount (₹)" error={err[`fixedCharges[${i}].amount`]}><Input inputMode="decimal" value={c.amount} disabled={!editable} onChange={(e) => setCharge(c.key, { amount: e.target.value })} aria-label={`Charge ${i + 1} amount`} /></Field>
            {editable && <Button variant="ghost" icon="trash" aria-label={`Remove charge ${i + 1}`} onClick={() => setForm({ ...form, charges: form.charges.filter((x) => x.key !== c.key) })} />}
          </div>
        ))}
        {err.fixedCharges && <span className="field-error">{err.fixedCharges}</span>}
        {editable && form.charges.length < 10 && <Button variant="ghost" icon="plus" onClick={addCharge}>Add charge</Button>}
      </fieldset>
      <div className="row between">
        <span className="muted small">Last changed {fmtDateTime(config.updatedAt)}</span>
        {editable && <Button variant="primary" loading={save.isPending} onClick={submit}>Save rates</Button>}
      </div>
    </div>
  );
}

/** The rate configuration bills are generated from. */
export function RatesTab() {
  const config = useBillingConfig();
  if (config.isLoading) return <Spinner />;
  if (!config.data) return <ErrorState error={config.error} onRetry={() => config.refetch()} />;
  return <RatesForm key={config.data.updatedAt} config={config.data} />;
}
