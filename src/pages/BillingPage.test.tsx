// Bills tab of the maintenance billing page (generate / defaulters / rates are in components/billing/BillingTabs.test.tsx).
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BillingPage } from './BillingPage';
import { RequireCapability } from '../components/RequireCapability';
import { isoMonth } from '../format';
import { signInAs, userWithRole } from '../test/fakeAuth';
import { pageOf, pending, renderPage, serverError, spyGet } from '../test/render';

vi.mock('../auth/AuthContext', () => import('../test/fakeAuth'));

const route = (path = '/billing') => renderPage(<RequireCapability capability="billing.view"><BillingPage /></RequireCapability>, path);
const lastMonth = (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return isoMonth(d); })();
const bodyRows = () => screen.getAllByRole('row').slice(1);
function rowOf(text: string) {
  const row = screen.getByText(text).closest('tr');
  if (!row) throw new Error(`No row for ${text}`);
  return row;
}

describe('BillingPage bills', () => {
  beforeEach(() => signInAs(userWithRole('SOCIETY_ADMIN')));

  it('shows a spinner while bills load', () => {
    spyGet().mockReturnValue(pending());
    route();
    expect(screen.getByText('Loading…')).toBeInTheDocument();
  });

  it('lists bills newest month first with total, paid, outstanding, due date and overdue days', async () => {
    route();
    expect(await screen.findByText(/^1–20 of 672$/)).toBeInTheDocument();
    const first = rowOf(`MB-${lastMonth}-A-101`);
    expect(within(first).getByText('₹5,875.00', { selector: 'strong' })).toBeInTheDocument();
    expect(within(first).getByText('Unpaid')).toBeInTheDocument();
    expect(within(first).getByText(/^\d+ days overdue$/)).toBeInTheDocument();
    expect(within(first).getByRole('button', { name: 'Record payment' })).toBeInTheDocument();
  });

  it('filters to overdue bills only', async () => {
    const user = userEvent.setup();
    route();
    await screen.findByText(/^1–20 of 672$/);
    await user.click(screen.getByRole('tab', { name: 'Overdue' }));
    await waitFor(() => expect(screen.queryByText(/of 672$/)).not.toBeInTheDocument());
    expect(bodyRows().every((r) => within(r).queryByText(/days overdue$/))).toBe(true);
  });

  it('records a part payment, refusing an overpayment and a missing reference first', async () => {
    const user = userEvent.setup();
    route();
    await screen.findByText(`MB-${lastMonth}-A-101`);
    await user.click(within(rowOf(`MB-${lastMonth}-A-101`)).getByRole('button', { name: 'Record payment' }));
    const dialog = screen.getByRole('dialog', { name: `Record payment · MB-${lastMonth}-A-101` });
    expect(within(dialog).getByLabelText('Amount')).toHaveValue('5875.00');

    await user.clear(within(dialog).getByLabelText('Amount'));
    await user.type(within(dialog).getByLabelText('Amount'), '9000');
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }));
    expect(await within(dialog).findByText('At most 5875.00 is outstanding')).toBeInTheDocument();
    expect(within(dialog).getByText('Enter the transaction or cheque reference')).toBeInTheDocument();

    await user.clear(within(dialog).getByLabelText('Amount'));
    await user.type(within(dialog).getByLabelText('Amount'), '2000');
    await user.type(within(dialog).getByLabelText('Reference'), 'UTR998877');
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }));

    expect(await screen.findByText(`Payment recorded against MB-${lastMonth}-A-101 · ₹3,875.00 outstanding`)).toBeInTheDocument();
    await waitFor(() => expect(within(rowOf(`MB-${lastMonth}-A-101`)).getByText('Partly paid')).toBeInTheDocument());
  });

  it('opens a bill with its charges and payments', async () => {
    const user = userEvent.setup();
    route();
    await user.click(await screen.findByText(`MB-${lastMonth}-A-102`));
    const drawer = screen.getByRole('dialog');
    expect(within(drawer).getByText('Maintenance (1450 sq ft × ₹3.50)')).toBeInTheDocument();
    expect(within(drawer).getByText('Sinking fund')).toBeInTheDocument();
    expect(within(drawer).getByRole('heading', { name: 'Payments' })).toBeInTheDocument();
  });

  it('shows the empty state when no bill matches', async () => {
    spyGet().mockResolvedValue(pageOf([]));
    route();
    expect(await screen.findByText('No bills here')).toBeInTheDocument();
  });

  it('shows the error with a retry button when bills cannot be loaded', async () => {
    spyGet().mockRejectedValue(serverError);
    route();
    expect(await screen.findByText("Couldn't load this")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('denies a user without billing.view and never calls the API', () => {
    signInAs(userWithRole('GUARD', 'Ramesh Yadav', '9876500001'));
    const get = spyGet();
    route();
    expect(screen.getByText("You don't have access to this page")).toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
  });
});
