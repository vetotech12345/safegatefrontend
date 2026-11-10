import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { http } from '../api/client';
import type { ComplaintReport, DailyCount, DeliveryReport, VisitorReport } from '../api/types';
import { BarChart, HBarList } from '../components/BarChart';
import { Button, Card, ErrorState, Field, Input, PageHeader, Spinner, Tabs } from '../components/ui';
import { daysAgo, fmtDay } from '../format';

type Kind = 'visitors' | 'deliveries' | 'complaints';
const PRESETS = [{ label: '7 days', days: 7 }, { label: '14 days', days: 14 }, { label: '30 days', days: 30 }];

export function ReportsPage() {
  const [kind, setKind] = useState<Kind>('visitors');
  const [from, setFrom] = useState(daysAgo(6));
  const [to, setTo] = useState(daysAgo(0));
  const [table, setTable] = useState(false);
  const r = useQuery({ queryKey: ['report', kind, from, to], queryFn: () => http.get<VisitorReport | DeliveryReport | ComplaintReport>(`/reports/${kind}`, { from, to }) });

  return (
    <>
      <PageHeader title="Reports" subtitle="Gate traffic and complaint trends for a date range (society time zone)." />
      <div className="toolbar plain wrap">
        <Tabs value={kind} onChange={setKind} options={[{ value: 'visitors', label: 'Visitors' }, { value: 'deliveries', label: 'Deliveries' }, { value: 'complaints', label: 'Complaints' }]} />
        <div className="row gap-s wrap grow-end">
          {PRESETS.map((p) => (
            <Button key={p.days} variant={from === daysAgo(p.days - 1) && to === daysAgo(0) ? 'primary' : 'ghost'} onClick={() => { setFrom(daysAgo(p.days - 1)); setTo(daysAgo(0)); }}>{p.label}</Button>
          ))}
          <Field label="From"><Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="To"><Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></Field>
        </div>
      </div>
      {r.isLoading ? <Spinner /> : r.error || !r.data ? <ErrorState error={r.error} onRetry={() => r.refetch()} /> : (
        <ReportBody kind={kind} data={r.data} table={table} setTable={setTable} />
      )}
    </>
  );
}

function ReportBody({ kind, data, table, setTable }: { kind: Kind; data: VisitorReport | DeliveryReport | ComplaintReport; table: boolean; setTable: (b: boolean) => void }) {
  let kpis: [string, string | number][] = [];
  let breakdowns: [string, Record<string, number>][] = [];
  if (kind === 'visitors') {
    const v = data as VisitorReport;
    kpis = [['Visitors', v.total], ['Entered', v.entered], ['Pre-invited', v.invited], ['Rejected', v.rejected]];
    breakdowns = [['By visitor type', v.byType], ['By status', v.byStatus]];
  } else if (kind === 'deliveries') {
    const d = data as DeliveryReport;
    kpis = [['Deliveries', d.total], ['Entered', d.entered], ['Left at gate', d.leftAtGate], ['Rejected', d.rejected]];
    breakdowns = [['By category', d.byCategory], ['By status', d.byStatus]];
  } else {
    const c = data as ComplaintReport;
    kpis = [['Raised', c.raised], ['Resolved', c.resolved], ['Open now', c.currentlyOpen],
      ['Avg. resolution', c.averageResolutionHours == null ? '—' : c.averageResolutionHours < 48 ? `${c.averageResolutionHours.toFixed(1)} h` : `${(c.averageResolutionHours / 24).toFixed(1)} d`]];
    breakdowns = [['By category', c.byCategory], ['By status', c.byStatus]];
  }
  const daily: DailyCount[] = data.daily;
  const noun = kind === 'complaints' ? 'complaints raised' : kind;

  return (
    <>
      <div className="stats four">
        {kpis.map(([l, v]) => <div key={l} className="stat"><div className="stat-label">{l}</div><div className="stat-value">{v}</div></div>)}
      </div>
      <Card title={`Daily ${noun}`} actions={<Button variant="ghost" icon={table ? 'chart' : 'table'} onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</Button>}>
        {table ? (
          <div className="table-wrap">
            <table className="table compact">
              <thead><tr><th>Date</th><th className="right">Total</th><th>Breakdown</th></tr></thead>
              <tbody>{daily.map((d) => <tr key={d.date}><td>{fmtDay(d.date)}</td><td className="right">{d.total}</td><td className="muted small">{Object.entries(d.breakdown).map(([k, n]) => `${k.toLowerCase().replace(/_/g, ' ')} ${n}`).join(' · ') || '—'}</td></tr>)}</tbody>
            </table>
          </div>
        ) : <BarChart data={daily.map((d) => ({ label: d.date, value: d.total }))} height={240} />}
      </Card>
      <div className="grid-2">
        {breakdowns.map(([title, values]) => <Card key={title} title={title}><HBarList data={values} /></Card>)}
      </div>
    </>
  );
}
