import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SosPage } from './SosPage';
import { http } from '../api/client';
import { ApiError } from '../api/errors';
import { RequireCapability } from '../components/RequireCapability';
import { signInAs, userWithRole } from '../test/fakeAuth';
import { pageOf, pending, renderPage, serverError, spyGet } from '../test/render';

vi.mock('../auth/AuthContext', () => import('../test/fakeAuth'));

/** The page as App.tsx mounts it: behind the sos.view capability. */
const sosRoute = () => renderPage(<RequireCapability capability="sos.view"><SosPage /></RequireCapability>);

function rowOf(resident: string) {
  const row = screen.getByText(resident).closest('tr');
  if (!row) throw new Error(`No row for ${resident}`);
  return row;
}

describe('SosPage', () => {
  beforeEach(() => signInAs(userWithRole('SOCIETY_ADMIN')));

  it('shows a spinner while open alerts load', () => {
    spyGet().mockReturnValue(pending());
    sosRoute();
    expect(screen.getByText('Loading…')).toBeInTheDocument();
  });

  it('lists open alerts with flat, resident, phone, type, elapsed time, status and responder', async () => {
    sosRoute();
    await screen.findByText('Aarav Mehta');
    const aarav = rowOf('Aarav Mehta');
    expect(within(aarav).getByText('A-1204')).toBeInTheDocument();
    expect(within(aarav).getByRole('link', { name: '9876543210' })).toHaveAttribute('href', 'tel:+919876543210');
    expect(within(aarav).getByText('Medical')).toBeInTheDocument();
    expect(within(aarav).getByText('Raised')).toBeInTheDocument();
    expect(within(aarav).getByText(/^\d+ min \d{2} s$/)).toBeInTheDocument();
    expect(within(aarav).getByRole('button', { name: 'Acknowledge' })).toBeInTheDocument();

    const neha = rowOf('Neha Sharma');
    expect(within(neha).getByText('Acknowledged')).toBeInTheDocument();
    expect(within(neha).getByText('Ramesh Yadav')).toBeInTheDocument();
    expect(within(neha).queryByRole('button', { name: 'Acknowledge' })).not.toBeInTheDocument();

    expect(screen.queryByText('Rohan Gupta')).not.toBeInTheDocument(); // resolved two days ago
    expect(screen.getByText(/^Last updated/)).toBeInTheDocument();
  });

  it('shows the empty state when nothing is open', async () => {
    spyGet().mockResolvedValue(pageOf([]));
    sosRoute();
    expect(await screen.findByText('No open SOS alerts')).toBeInTheDocument();
  });

  it('shows the error with a retry button when alerts cannot be loaded', async () => {
    spyGet().mockRejectedValue(serverError);
    sosRoute();
    expect(await screen.findByText("Couldn't load this")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('denies a user without the sos.view capability and never calls the API', () => {
    signInAs(userWithRole('GUARD', 'Ramesh Yadav', '9876500001'));
    const get = spyGet();
    sosRoute();
    expect(screen.getByText("You don't have access to this page")).toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
  });

  it('acknowledges optimistically, before the server answers', async () => {
    const user = userEvent.setup();
    sosRoute();
    await screen.findByText('Aarav Mehta');
    const post = vi.spyOn(http, 'post').mockReturnValue(pending());

    await user.click(within(rowOf('Aarav Mehta')).getByRole('button', { name: 'Acknowledge' }));

    const row = rowOf('Aarav Mehta');
    expect(within(row).getByText('Acknowledged')).toBeInTheDocument();
    expect(within(row).getByText('Anita Desai')).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith(expect.stringMatching(/^\/emergency-alerts\/[^/]+\/acknowledge$/));
  });

  it('rolls the row back and explains why when the server refuses the acknowledge', async () => {
    const user = userEvent.setup();
    sosRoute();
    await screen.findByText('Aarav Mehta');
    vi.spyOn(http, 'post').mockRejectedValue(
      new ApiError(409, { code: 'ALERT_ALREADY_ACKNOWLEDGED', message: 'Ramesh Yadav already acknowledged this alert.' }));

    await user.click(within(rowOf('Aarav Mehta')).getByRole('button', { name: 'Acknowledge' }));

    expect(await screen.findByText('Ramesh Yadav already acknowledged this alert.')).toBeInTheDocument();
    const row = rowOf('Aarav Mehta');
    expect(within(row).getByText('Raised')).toBeInTheDocument();
    expect(within(row).queryByText('Anita Desai')).not.toBeInTheDocument();
  });

  it('requires a resolution note, then resolves and removes the alert', async () => {
    const user = userEvent.setup();
    sosRoute();
    await screen.findByText('Neha Sharma');
    const post = vi.spyOn(http, 'post');

    await user.click(within(rowOf('Neha Sharma')).getByRole('button', { name: 'Resolve' }));
    const dialog = screen.getByRole('dialog', { name: 'Resolve SOS from B-703' });
    await user.click(within(dialog).getByRole('button', { name: 'Resolve alert' }));
    expect(within(dialog).getByText('Describe how the alert was resolved')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText('Resolution note'), 'Lift technician freed them at 10:40');
    await user.click(within(dialog).getByRole('button', { name: 'Resolve alert' }));

    expect(await screen.findByText('SOS from B-703 resolved')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Neha Sharma')).not.toBeInTheDocument());
    expect(post).toHaveBeenCalledWith(expect.stringMatching(/\/resolve$/), { note: 'Lift technician freed them at 10:40' });
  });
});
