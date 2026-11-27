import { useState } from 'react';
import { COMMUNITY_STATUS_LABELS, EVENT_CATEGORY_LABELS, useCancelEvent, type CommunityItem } from '../../api/community';
import { CANCEL_REASON_MAX, type Poll, type SocietyEvent } from '../../api/types/community';
import { fmtDateTime } from '../../format';
import { Button, Drawer, Field, InfoList, Modal, StatusBadge, Textarea, fieldErrors } from '../ui';

export const totalVotes = (p: Poll) => p.options.reduce((n, o) => n + o.votes, 0);
const percent = (votes: number, total: number) => (total ? Math.round((votes / total) * 100) : 0);

/** Vote count per option, with a bar showing its share. */
export function PollResults({ poll }: { poll: Poll }) {
  const total = totalVotes(poll);
  return (
    <ul className="poll-results">
      {poll.options.map((o) => (
        <li key={o.id}>
          <div className="row between"><span>{o.text}</span><span className="muted small">{o.votes} · {percent(o.votes, total)}%</span></div>
          <div className="vote-bar" aria-hidden="true"><span style={{ width: `${percent(o.votes, total)}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

/** Read-only details of a poll or an event. */
export function CommunityDrawer({ item, onClose }: { item: CommunityItem; onClose: () => void }) {
  const status = <StatusBadge status={item.status} label={COMMUNITY_STATUS_LABELS[item.status]} />;
  if (item.kind === 'poll') {
    const p = item.poll;
    return (
      <Drawer title={p.question} subtitle={`Poll by ${p.createdBy.name}`} onClose={onClose}>
        <InfoList items={[
          ['Status', status], ['Created', fmtDateTime(p.createdAt)], ['Closes', fmtDateTime(p.closesAt)],
          ['Closed early', p.closedEarlyAt ? fmtDateTime(p.closedEarlyAt) : null], ['Total votes', totalVotes(p)],
        ]} />
        <h3>Results</h3>
        <PollResults poll={p} />
      </Drawer>
    );
  }
  const e = item.event;
  return (
    <Drawer title={e.title} subtitle={`${EVENT_CATEGORY_LABELS[e.category]} · organised by ${e.organizer.name}`} onClose={onClose}>
      <InfoList items={[
        ['Status', status], ['Starts', fmtDateTime(e.startsAt)], ['Ends', fmtDateTime(e.endsAt)], ['Venue', e.venue],
        ['Going', `${e.goingCount} ${e.goingCount === 1 ? 'person' : 'people'}`], ['Created', fmtDateTime(e.createdAt)],
        ['Cancelled', e.cancelledAt ? fmtDateTime(e.cancelledAt) : null], ['Cancellation reason', e.cancellationReason],
      ]} />
      <h3>Description</h3>
      <p>{e.description}</p>
    </Drawer>
  );
}

/** Cancelling an event requires a reason, which residents who RSVP'd are told. */
export function CancelEventModal({ event, onClose }: { event: SocietyEvent; onClose: () => void }) {
  const cancel = useCancelEvent();
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const missing = !reason.trim();
  const error = touched && missing ? 'Tell residents why the event is cancelled' : fieldErrors(cancel.error).reason;

  const submit = () => {
    setTouched(true);
    if (missing) return;
    cancel.mutate({ event, reason: reason.trim() }, { onSuccess: onClose });
  };

  return (
    <Modal title={`Cancel “${event.title}”?`} onClose={onClose} footer={<>
      <Button onClick={onClose}>Keep event</Button>
      <Button variant="danger" loading={cancel.isPending} onClick={submit}>Cancel event</Button>
    </>}>
      <p className="muted">{event.goingCount} {event.goingCount === 1 ? 'person has' : 'people have'} RSVP'd. They will be told the event is cancelled and why.</p>
      <Field label="Reason" error={error} hint={`Required · up to ${CANCEL_REASON_MAX} characters`}>
        <Textarea rows={3} maxLength={CANCEL_REASON_MAX} value={reason} onChange={(ev) => setReason(ev.target.value)} aria-label="Reason"
          placeholder="e.g. Heavy rain forecast; we will announce a new date" />
      </Field>
    </Modal>
  );
}
