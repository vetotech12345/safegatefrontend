import type { TimelineEvent } from '../api/types';
import { fmtDateTime } from '../format';

export function Timeline({ events }: { events: TimelineEvent[] }) {
  if (!events.length) return <p className="muted small">No history recorded.</p>;
  return (
    <ol className="timeline steps">
      {events.map((e, i) => (
        <li key={i}>
          <span className="step-dot" />
          <div>
            <strong>{e.title}</strong>
            <div className="muted small">{fmtDateTime(e.at)}{e.actor ? ` · ${e.actor}` : ''}</div>
            {e.description && <div className="small">{e.description}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}
