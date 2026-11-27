import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PassesPage } from './PassesPage';
import { GATE_PASS_CSV_HEADER, KID_PASS_CSV_HEADER } from '../api/passes';
import { RequireCapability } from '../components/RequireCapability';
import { isoDate } from '../format';
import { signInAs, userWithRole } from '../test/fakeAuth';
import { pageOf, pending, renderPage, serverError, spyGet } from '../test/render';
import { toCsv } from '../utils/csv';

vi.mock('../auth/AuthContext', () => import('../test/fakeAuth'));
// jsdom cannot save files: capture what the page asks to download instead.
const download = vi.hoisted(() => vi.fn());
vi.mock('../utils/csv', async (importOriginal) => ({ ...(await importOriginal<typeof import('../utils/csv')>()), downloadCsv: download }));

const route = (path = '/passes') => renderPage(<RequireCapability capability="passes.view"><PassesPage /></RequireCapability>, path);
const bodyRows = () => screen.getAllByRole('row').slice(1);
const daysAgo = (n: number) => isoDate(new Date(Date.now() - n * 86_400_000));
const today = () => isoDate(new Date());

/** The last CSV the page exported, as file name, header and data rows. */
function lastExport() {
  const call = download.mock.lastCall;
  if (!call) throw new Error('Nothing was exported');
  const [filename, header, rows] = call;
  return { filename: String(filename), header, rows: Array.isArray(rows) ? rows : [] };
}

describe('PassesPage', () => {
  beforeEach(() => {
    signInAs(userWithRole('SOCIETY_ADMIN'));
    download.mockClear();
  });

  it('shows a spinner while passes load', () => {
    spyGet().mockReturnValue(pending());
    route();
    expect(screen.getByText('Loading…')).toBeInTheDocument();
  });

  it('lists gate passes, current first, 20 per page, with a note that filtering happens in the browser', async () => {
    const user = userEvent.setup();
    route();
    expect(await screen.findByText(/^1–20 of 30$/)).toBeInTheDocument();
    expect(bodyRows()).toHaveLength(20);
    expect(within(bodyRows()[0]).getByText('Active')).toBeInTheDocument();
    expect(screen.getByText(/Filtered and paged in your browser/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText(/^21–30 of 30$/)).toBeInTheDocument();
    expect(bodyRows()).toHaveLength(10);
  });

  it('combines status and pass type filters', async () => {
    const user = userEvent.setup();
    route();
    await screen.findByText(/^1–20 of 30$/);

    await user.selectOptions(screen.getByLabelText('Status'), 'Stopped');
    await user.selectOptions(screen.getByLabelText('Pass type'), 'Donation');
    expect(screen.getByText(/^1 of 30 gate passes match/)).toBeInTheDocument();
    const [row] = bodyRows();
    expect(within(row).getByText('Carrier name did not match the pass')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Pass type'), 'Shifting');
    expect(screen.getByText('No gate passes match these filters')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText(/^1–20 of 30$/)).toBeInTheDocument();
  });

  it('combines flat and date range filters', async () => {
    const user = userEvent.setup();
    route();
    await screen.findByText(/^1–20 of 30$/);

    fireEvent.change(screen.getByLabelText('From date'), { target: { value: daysAgo(3) } });
    fireEvent.change(screen.getByLabelText('To date'), { target: { value: daysAgo(2) } });
    expect(screen.getByText(/^2 of 30 gate passes match/)).toBeInTheDocument();

    await waitFor(() => expect(within(screen.getByLabelText('Flat')).getByRole('option', { name: 'C-304' })).toBeInTheDocument());
    await user.selectOptions(screen.getByLabelText('Flat'), 'C-304');
    expect(screen.getByText(/^1 of 30 gate passes match/)).toBeInTheDocument();
    expect(within(bodyRows()[0]).getByText('Sofa set ×1')).toBeInTheDocument();
  });

  it('exports every filtered gate pass, not just the visible page', async () => {
    const user = userEvent.setup();
    route();
    await screen.findByText(/^1–20 of 30$/);

    await user.click(screen.getByRole('button', { name: 'Export CSV' }));
    const all = lastExport();
    expect(all.filename).toBe(`gate-passes-${today()}.csv`);
    expect(all.header).toEqual(GATE_PASS_CSV_HEADER);
    expect(all.rows).toHaveLength(30);
    expect(await screen.findByText(`Exported 30 gate passes to gate-passes-${today()}.csv`)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('From date'), { target: { value: daysAgo(3) } });
    fireEvent.change(screen.getByLabelText('To date'), { target: { value: daysAgo(2) } });
    await user.click(screen.getByRole('button', { name: 'Export CSV' }));
    const ranged = lastExport();
    expect(ranged.filename).toBe(`gate-passes-${daysAgo(3)}-to-${daysAgo(2)}.csv`);
    const csv = toCsv(ranged.header, ranged.rows);
    expect(csv.split('\r\n')).toHaveLength(3);
    expect(csv).toContain(',C-304,Sale,Sofa set ×1,');
    expect(csv).toContain(',Stopped,');
  });

  it('shows kid exit passes with their own filters and export', async () => {
    const user = userEvent.setup();
    route('/passes?tab=kid');
    expect(await screen.findByText(/^1–20 of 25$/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Pass type')).not.toBeInTheDocument();
    expect(within(bodyRows()[0]).getByText('Out')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Status'), 'Out');
    expect(screen.getByText(/^1 of 25 kid exit passes match/)).toBeInTheDocument();
    expect(within(bodyRows()[0]).getByText('Alone')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Export CSV' }));
    const { filename, header, rows } = lastExport();
    expect(filename).toBe(`kid-exit-passes-${today()}.csv`);
    expect(header).toEqual(KID_PASS_CSV_HEADER);
    expect(rows).toHaveLength(1);
    expect(rows[0][KID_PASS_CSV_HEADER.indexOf('Status')]).toBe('Out');
  });

  it('shows the empty state and disables export when there are no passes', async () => {
    // Empty pass lists; the flat picker's list stays an (empty) array as the real endpoint returns.
    spyGet().mockImplementation((path) => Promise.resolve(path === '/society/flats' ? [] : pageOf([])));
    route();
    expect(await screen.findByText('No gate passes yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
  });

  it('shows the error with a retry button when passes cannot be loaded', async () => {
    spyGet().mockRejectedValue(serverError);
    route();
    expect(await screen.findByText("Couldn't load this")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('denies a user without passes.view and never calls the API', () => {
    signInAs(userWithRole('GUARD', 'Ramesh Yadav', '9876500001'));
    const get = spyGet();
    route();
    expect(screen.getByText("You don't have access to this page")).toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
  });
});
