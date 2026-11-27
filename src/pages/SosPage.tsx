import { useEffect, useState } from 'react';
import { ALERT_CATEGORY_LABELS, ALERT_STATUS_LABELS, SOS_REFRESH_MS, useAcknowledgeAlert, useActiveAlerts } from '../api/sos';
import type { EmergencyAlert } from '../api/types/sos';
import { useAuth } from '../auth/AuthContext';
import { playAlertSound, readSoundPref, unlockAlertSound, writeSoundPref } from '../components/sos/alertSound';
import { ResolveAlertModal, SosArrivalBanner, useNow } from '../components/sos/SosWidgets';
import { useAlertArrivals } from '../components/sos/useAlertArrivals';
import { Button, Card, DataTable, EmptyState, ErrorState, PageHeader, Spinner, StatusBadge, errorMessage, type Column } from '../components/ui';
import { fmtDateTime, fmtDuration } from '../format';
import { can } from '../utils/permissions';

const clock = new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Live monitor of open emergency alerts for the society office. */
export function SosPage() {
  const { user } = useAuth();
  const alerts = useActiveAlerts();
  const acknowledge = useAcknowledgeAlert();
  const [resolving, setResolving] = useState<EmergencyAlert | null>(null);
  const [soundOn, setSoundOn] = useState(readSoundPref);
  const now = useNow();
  const { arrivals, dismiss } = useAlertArrivals(alerts.data?.content, alerts.dataUpdatedAt);
  const mayAcknowledge = can(user, 'sos.acknowledge');
  const mayResolve = can(user, 'sos.resolve');

  // Browsers allow audio only after a user gesture: unlock on the first click or key press anywhere.
  useEffect(() => {
    const unlock = () => unlockAlertSound();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Sound for each new batch of arrivals (an external side effect, so it belongs in an effect).
  const latestArrival = arrivals[0]?.id;
  useEffect(() => {
    if (latestArrival && soundOn) playAlertSound();
  }, [latestArrival, soundOn]);

  const toggleSound = () => {
    const next = !soundOn;
    unlockAlertSound();
    writeSoundPref(next);
    setSoundOn(next);
  };

  const columns: Column<EmergencyAlert>[] = [
    { key: 'flat', header: 'Flat', render: (a) => <strong className="nowrap">{a.flat.label}</strong> },
    { key: 'resident', header: 'Resident', render: (a) => <div>{a.raisedBy.name}{a.note && <div className="muted small">“{a.note}”</div>}</div> },
    { key: 'phone', header: 'Phone', render: (a) => <a href={`tel:+91${a.raisedBy.mobile}`}>{a.raisedBy.mobile}</a> },
    { key: 'type', header: 'Alert type', render: (a) => ALERT_CATEGORY_LABELS[a.category] },
    { key: 'raised', header: 'Raised at', render: (a) => fmtDateTime(a.raisedAt) },
    { key: 'elapsed', header: 'Elapsed', className: 'num', render: (a) => <span className="sos-elapsed">{fmtDuration(a.raisedAt, now)}</span> },
    { key: 'status', header: 'Status', render: (a) => <StatusBadge status={a.status} label={ALERT_STATUS_LABELS[a.status]} /> },
    {
      key: 'ack', header: 'Acknowledged by', render: (a) => (a.acknowledgedBy
        ? <div>{a.acknowledgedBy.name}<div className="muted small">{fmtDateTime(a.acknowledgedAt)}</div></div>
        : <span className="muted">—</span>),
    },
    {
      key: 'actions', header: '', render: (a) => (
        <div className="row gap-xs">
          {mayAcknowledge && a.status === 'RAISED' && (
            <Button variant="primary" disabled={acknowledge.isPending && acknowledge.variables?.alert.id === a.id}
              onClick={() => acknowledge.mutate({ alert: a })}>Acknowledge</Button>
          )}
          {mayResolve && <Button onClick={() => setResolving(a)}>Resolve</Button>}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="SOS alerts" subtitle={`Open emergency alerts from residents. Refreshes every ${SOS_REFRESH_MS / 1000} s while this tab is visible.`}
        actions={<>
          <Button aria-pressed={soundOn} onClick={toggleSound}>{soundOn ? 'Sound on' : 'Sound off'}</Button>
          <Button icon="refresh" loading={alerts.isFetching} onClick={() => alerts.refetch()}>Refresh</Button>
        </>} />
      <SosArrivalBanner arrivals={arrivals} onDismiss={dismiss} />
      {alerts.dataUpdatedAt > 0 && (
        <p className="muted small sos-updated">
          Last updated {clock.format(alerts.dataUpdatedAt)}
          {alerts.isError && alerts.data && <span className="sos-stale"> · Couldn't refresh: {errorMessage(alerts.error)}</span>}
          {soundOn && <> · Browsers play the alert sound only after you've clicked or typed on this page.</>}
        </p>
      )}
      <Card pad={false}>
        {alerts.isLoading ? <Spinner /> : !alerts.data ? <ErrorState error={alerts.error} onRetry={() => alerts.refetch()} /> : (
          <DataTable columns={columns} rows={alerts.data.content}
            empty={<EmptyState icon="shield" title="No open SOS alerts">New alerts appear here within {SOS_REFRESH_MS / 1000} seconds.</EmptyState>} />
        )}
      </Card>
      {resolving && <ResolveAlertModal alert={resolving} onClose={() => setResolving(null)} />}
    </>
  );
}
