import {
  GATE_PASS_CSV_HEADER, GATE_STATUS_LABELS, KID_PASS_CSV_HEADER, KID_STATUS_LABELS, PURPOSE_LABELS, filterGatePasses, filterKidPasses,
  gatePassCsvRow, itemsSummary, kidPassCsvRow, useGatePasses, useKidPasses,
} from '../api/passes';
import { useUrlTab } from '../api/parkingApi';
import { GATE_PASS_PURPOSES, GATE_PASS_STATUSES, KID_PASS_STATUSES, type GatePass, type KidExitPass } from '../api/types/passes';
import { PassLog } from '../components/passes/PassLog';
import { Card, PageHeader, StatusBadge, Tabs, enumOptions, type Column } from '../components/ui';
import { fmtDateTime } from '../format';

const TABS = ['gate', 'kid'] as const;

const validWindow = (from: string, until: string) => <div>{fmtDateTime(from)}<div className="muted small">until {fmtDateTime(until)}</div></div>;
const recorded = (at: string | null, by: string | null, gate?: string | null) =>
  (at ? <div>{fmtDateTime(at)}<div className="muted small">{[gate, by].filter(Boolean).join(' · ')}</div></div> : <span className="muted">—</span>);

const GATE_COLUMNS: Column<GatePass>[] = [
  { key: 'code', header: 'Code', render: (p) => <code>{p.code}</code> },
  { key: 'flat', header: 'Flat', render: (p) => <div>{p.flat.label}<div className="muted small">{p.createdBy.name}</div></div> },
  { key: 'purpose', header: 'Type', render: (p) => PURPOSE_LABELS[p.purpose] },
  { key: 'items', header: 'Items', render: (p) => itemsSummary(p) },
  { key: 'carrier', header: 'Carrier', render: (p) => <div>{p.carrier.name}{p.vehicleNumber && <div className="muted small">{p.vehicleNumber}</div>}</div> },
  { key: 'valid', header: 'Valid', render: (p) => validWindow(p.validFrom, p.validUntil) },
  { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} label={GATE_STATUS_LABELS[p.status]} /> },
  {
    key: 'checked', header: 'Checked at gate', render: (p) => (p.rejectionReason
      ? <div>{recorded(p.checkedAt, p.checkedBy, p.gate?.name)}<div className="small">{p.rejectionReason}</div></div>
      : recorded(p.checkedAt, p.checkedBy, p.gate?.name)),
  },
];

const KID_COLUMNS: Column<KidExitPass>[] = [
  { key: 'child', header: 'Child', render: (p) => <div><strong>{p.child.name}</strong>{p.note && <div className="muted small">{p.note}</div>}</div> },
  { key: 'flat', header: 'Flat', render: (p) => <div>{p.flat.label}<div className="muted small">{p.createdBy.name}</div></div> },
  { key: 'with', header: 'With', render: (p) => p.companion ?? 'Alone' },
  { key: 'valid', header: 'Window', render: (p) => validWindow(p.validFrom, p.validUntil) },
  { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} label={KID_STATUS_LABELS[p.status]} /> },
  { key: 'exit', header: 'Left', render: (p) => recorded(p.exitAt, p.exitRecordedBy, p.exitGate?.name) },
  { key: 'return', header: 'Returned', render: (p) => recorded(p.returnAt, p.returnRecordedBy) },
];

function GatePassTab() {
  return (
    <PassLog query={useGatePasses()} filter={filterGatePasses} columns={GATE_COLUMNS} noun="gate passes"
      statusOptions={enumOptions(GATE_PASS_STATUSES, GATE_STATUS_LABELS)} purposeOptions={enumOptions(GATE_PASS_PURPOSES, PURPOSE_LABELS)}
      csv={{ what: 'gate-passes', header: GATE_PASS_CSV_HEADER, row: gatePassCsvRow }} />
  );
}

function KidPassTab() {
  return (
    <PassLog query={useKidPasses()} filter={filterKidPasses} columns={KID_COLUMNS} noun="kid exit passes"
      statusOptions={enumOptions(KID_PASS_STATUSES, KID_STATUS_LABELS)}
      csv={{ what: 'kid-exit-passes', header: KID_PASS_CSV_HEADER, row: kidPassCsvRow }} />
  );
}

/** Read-only log of gate passes (items leaving a flat) and kid exit passes, as recorded by the guards. */
export function PassesPage() {
  const [tab, setTab] = useUrlTab(TABS, 'gate');
  return (
    <>
      <PageHeader title="Gate & kid passes" subtitle="Passes residents create in the app and guards check at the gate. Read-only." />
      <Card pad={false}>
        <div className="toolbar">
          <Tabs value={tab} onChange={setTab} options={[{ value: 'gate', label: 'Gate passes' }, { value: 'kid', label: 'Kid exit passes' }]} />
        </div>
        {tab === 'gate' ? <GatePassTab key="gate" /> : <KidPassTab key="kid" />}
      </Card>
    </>
  );
}
