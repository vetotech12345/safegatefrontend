import { useState } from 'react';
import { useAddBlackout, useAmenities, useRemoveBlackout } from '../../api/amenities';
import { fmtDate, isoDate } from '../../format';
import { Button, EmptyState, Field, Input, Modal, fieldErrors } from '../ui';

/** Dates an amenity cannot be booked. Reads the amenity from the list query so it updates after each change. */
export function BlackoutsModal({ amenityId, onClose }: { amenityId: string; onClose: () => void }) {
  const amenities = useAmenities();
  const add = useAddBlackout();
  const remove = useRemoveBlackout();
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  const [today] = useState(() => isoDate(new Date()));
  const amenity = amenities.data?.find((a) => a.id === amenityId);
  const err = fieldErrors(add.error);
  if (!amenity) return null;

  const submit = () => add.mutate({ amenity, date, reason: reason.trim() }, { onSuccess: () => { setDate(''); setReason(''); } });

  return (
    <Modal title={`Blocked dates · ${amenity.name}`} onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}>
      {amenity.blackouts.length ? (
        <ul className="blackouts">
          {amenity.blackouts.map((b) => (
            <li key={b.date} className="row between">
              <span><strong>{fmtDate(b.date)}</strong> <span className="muted">· {b.reason}</span></span>
              <Button variant="ghost" icon="trash" aria-label={`Unblock ${fmtDate(b.date)}`}
                loading={remove.isPending && remove.variables?.date === b.date} onClick={() => remove.mutate({ amenity, date: b.date })} />
            </li>
          ))}
        </ul>
      ) : <EmptyState icon="clock" title="No blocked dates" />}
      <div className="form-grid">
        <Field label="Date" error={err.date}><Input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} aria-label="Blocked date" /></Field>
        <Field label="Reason" error={err.reason}><Input value={reason} maxLength={100} onChange={(e) => setReason(e.target.value)} aria-label="Reason" placeholder="e.g. Annual maintenance" /></Field>
      </div>
      <Button variant="primary" loading={add.isPending} onClick={submit}>Block date</Button>
    </Modal>
  );
}
