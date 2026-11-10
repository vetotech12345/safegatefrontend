import { useState } from 'react';
import { fmtDay } from '../format';

interface Datum { label: string; value: number }

/** Single-series vertical bar chart with hover tooltip. Color: chart series 1 token. */
export function BarChart({ data, height = 200, unit = '' }: { data: Datum[]; height?: number; unit?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const nice = niceMax(max);
  const ticks = [0, nice / 2, nice];
  const w = 100 / Math.max(1, data.length);
  const labelEvery = Math.ceil(data.length / 10);

  return (
    <div className="chart" style={{ height }}>
      <div className="chart-plot">
        {ticks.map((t) => (
          <div key={t} className="chart-grid" style={{ bottom: `${(t / nice) * 100}%` }}><span>{t}</span></div>
        ))}
        {data.map((d, i) => (
          <div key={d.label} className="chart-col" style={{ left: `${i * w}%`, width: `${w}%` }}
            onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
            tabIndex={0} aria-label={`${fmtDay(d.label)}: ${d.value}${unit}`}>
            <div className={`chart-bar ${hover === i ? 'hover' : ''}`} style={{ height: `${(d.value / nice) * 100}%` }} />
            {hover === i && (
              <div className={`chart-tip ${i > data.length / 2 ? 'left' : ''}`}>
                <span className="muted small">{fmtDay(d.label)}</span>
                <strong>{d.value}{unit}</strong>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="chart-x">
        {data.map((d, i) => (
          <span key={d.label} style={{ left: `${(i + 0.5) * w}%` }}>{i % labelEvery === 0 ? fmtDay(d.label) : ''}</span>
        ))}
      </div>
    </div>
  );
}

function niceMax(n: number) {
  const pow = Math.pow(10, Math.floor(Math.log10(n)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pow >= n) return Math.max(2, m * pow);
  return n;
}

/** Ranked horizontal bars (magnitude). Text stays in ink colours; bar carries series 1. */
export function HBarList({ data, labels = {} }: { data: Record<string, number>; labels?: Record<string, string> }) {
  const rows = Object.entries(data).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...rows.map((r) => r[1]));
  const total = rows.reduce((a, r) => a + r[1], 0);
  if (!rows.length) return <div className="muted small">No data in this period.</div>;
  return (
    <ul className="hbars">
      {rows.map(([k, v]) => (
        <li key={k} title={`${labels[k] ?? k}: ${v} (${Math.round((v / total) * 100)}%)`}>
          <span className="hbar-label">{labels[k] ?? k.charAt(0) + k.slice(1).toLowerCase().replace(/_/g, ' ')}</span>
          <span className="hbar-track"><span className="hbar-fill" style={{ width: `${(v / max) * 100}%` }} /></span>
          <span className="hbar-value">{v}</span>
        </li>
      ))}
    </ul>
  );
}
