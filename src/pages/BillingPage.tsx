import { useUrlTab } from '../api/parkingApi';
import { BillsTab } from '../components/billing/BillsTab';
import { DefaultersTab } from '../components/billing/DefaultersTab';
import { GenerateTab } from '../components/billing/GenerateTab';
import { RatesTab } from '../components/billing/RatesTab';
import { Card, PageHeader, Tabs } from '../components/ui';

const TABS = ['bills', 'generate', 'defaulters', 'rates'] as const;
const LABELS: Record<(typeof TABS)[number], string> = { bills: 'Bills', generate: 'Generate', defaulters: 'Defaulters', rates: 'Rates' };

/** Monthly maintenance bills: generate from the rates, record payments, follow up on defaulters. */
export function BillingPage() {
  const [tab, setTab] = useUrlTab(TABS, 'bills');
  return (
    <>
      <PageHeader title="Maintenance billing" subtitle="Monthly bills per flat from the society's rates. Amounts are calculated by the server." />
      <Card pad={false}>
        <div className="toolbar">
          <Tabs value={tab} onChange={setTab} options={TABS.map((t) => ({ value: t, label: LABELS[t] }))} />
        </div>
        {tab === 'bills' && <BillsTab />}
        {tab === 'generate' && <GenerateTab />}
        {tab === 'defaulters' && <DefaultersTab />}
        {tab === 'rates' && <RatesTab />}
      </Card>
    </>
  );
}
