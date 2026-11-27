import { useEffect, useState } from 'react';
import { ALERT_CATEGORY_LABELS, useResolveAlert } from '../../api/sos';
import { RESOLVE_NOTE_MAX, type EmergencyAlert } from '../../api/types/sos';
import { Button, Field, Modal, Textarea, fieldErrors } from '../ui';
import { Icon } from '../icons';

/** Current time, ticking every `intervalMs` (for live elapsed timers). */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/** Red banner for alerts raised since the page opened. Its pulse animation is off under prefers-reduced-motion. */
export function SosArrivalBanner({ arrivals, onDismiss }: { arrivals: EmergencyAlert[]; onDismiss: () => void }) {
  if (!arrivals.length) return null;
  return (
    <div className="sos-banner" role="alert">
      <Icon name="alert" size={20} />
      <div className="grow">
        <strong>{arrivals.length === 1 ? 'New SOS alert' : `${arrivals.length} new SOS alerts`}</strong>
        <ul>
          {arrivals.map((a) => (
            <li key={a.id}>{ALERT_CATEGORY_LABELS[a.category]} · {a.flat.label} · {a.raisedBy.name}{a.note ? ` — “${a.note}”` : ''}</li>
          ))}
        </ul>
      </div>
      <Button variant="ghost" onClick={onDismiss}>Dismiss</Button>
    </div>
  );
}

/** Resolve requires a note (the contract makes it optional; the office always records what was done). */
export function ResolveAlertModal({ alert, onClose }: { alert: EmergencyAlert; onClose: () => void }) {
  const resolve = useResolveAlert();
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState(false);
  const serverErrors = fieldErrors(resolve.error);
  const missing = !note.trim();
  const error = touched && missing ? 'Describe how the alert was resolved' : serverErrors.note;

  const submit = () => {
    setTouched(true);
    if (missing) return;
    resolve.mutate({ alert, note: note.trim() }, { onSuccess: onClose });
  };

  return (
    <Modal title={`Resolve SOS from ${alert.flat.label}`} onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" icon="check" loading={resolve.isPending} onClick={submit}>Resolve alert</Button>
    </>}>
      <p className="muted">{ALERT_CATEGORY_LABELS[alert.category]} alert raised by {alert.raisedBy.name}.</p>
      <Field label="Resolution note" error={error} hint={`Required · up to ${RESOLVE_NOTE_MAX} characters`}>
        <Textarea rows={3} maxLength={RESOLVE_NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Ambulance arrived at 10:42, resident taken to hospital" aria-label="Resolution note" />
      </Field>
    </Modal>
  );
}
