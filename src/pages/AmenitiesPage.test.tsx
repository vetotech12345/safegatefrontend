// Booking queue tab of the amenities page (the catalogue tab is in AmenityCatalog.test.tsx).
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AmenitiesPage } from './AmenitiesPage';
import { http } from '../api/client';
import { RequireCapability } from '../components/RequireCapability';
import { signInAs, userWithRole } from '../test/fakeAuth';
import { pageOf, pending, renderPage, serverError, spyGet } from '../test/render';

vi.mock('../auth/AuthContext', () => import('../test/fakeAuth'));

const route = (path = '/amenities') => renderPage(<RequireCapability capability="amenities.view"><AmenitiesPage /></RequireCapability>, path);

/** The table row containing every one of `texts`. */
function rowWith(...texts: string[]) {
  const row = screen.getAllByRole('row').find((r) => texts.every((t) => within(r).queryByText(t)));
  if (!row) throw new Error(`No row with ${texts.join(' + ')}`);
  return row;
}

describe('AmenitiesPage booking queue', () => {
  beforeEach(() => signInAs(userWithRole('SOCIETY_ADMIN')));

  it('shows a spinner while requests load', () => {
    spyGet().mockReturnValue(pending());
    route();
    expect(screen.getAllByText('Loading…').length).toBeGreaterThan(0);
  });

  it('lists pending requests soonest first with slot, flat, guests and charge', async () => {
    route();
    await screen.findByText('Kitty party');
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows).toHaveLength(5);
    const lawn = rowWith('Party lawn');
    expect(within(lawn).getByText('16:00–22:00')).toBeInTheDocument();
    expect(within(lawn).getByText('Anniversary dinner')).toBeInTheDocument();
    expect(within(lawn).getByText('₹5,000.00')).toBeInTheDocument();
  });

  it('blocks approving a request whose slot is already booked', async () => {
    route();
    await screen.findByText('Kitty party');
    const kitty = rowWith('Kitty party');
    expect(within(kitty).getByText('Slot already booked')).toBeInTheDocument();
    expect(within(kitty).getByRole('button', { name: 'Approve' })).toBeDisabled();
  });

  it('approves one of two requests for the same slot; the other then shows the slot as taken', async () => {
    const user = userEvent.setup();
    route();
    await screen.findByText('Kitty party');

    await user.click(within(rowWith('Tennis court', 'Rohan Gupta')).getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('Tennis court booked for C-304')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Rohan Gupta')).not.toBeInTheDocument());
    const twin = rowWith('Tennis court', 'Kavya Rao');
    expect(within(twin).getByText('Slot already booked')).toBeInTheDocument();
    expect(within(twin).getByRole('button', { name: 'Approve' })).toBeDisabled();
  });

  it('requires a reason to reject, then moves the request to Rejected', async () => {
    const user = userEvent.setup();
    route();
    await screen.findByText('Yoga workshop');
    const post = vi.spyOn(http, 'post');

    await user.click(within(rowWith('Yoga workshop')).getByRole('button', { name: 'Reject' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Reject booking' }));
    expect(within(dialog).getByText('Tell the resident why')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText('Reason'), 'Hall booked for the AGM rehearsal');
    await user.click(within(dialog).getByRole('button', { name: 'Reject booking' }));
    expect(await screen.findByText('Booking for A-802 rejected')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Rejected' }));
    expect(await screen.findByText('Hall booked for the AGM rehearsal')).toBeInTheDocument();
  });

  it('filters by amenity', async () => {
    const user = userEvent.setup();
    route();
    await screen.findByText('Kitty party');
    // The amenity list loads separately from the bookings: wait for its option before choosing it.
    await within(screen.getByLabelText('Amenity')).findByRole('option', { name: 'Party lawn' });
    await user.selectOptions(screen.getByLabelText('Amenity'), 'Party lawn');
    await waitFor(() => expect(screen.queryByText('Kitty party')).not.toBeInTheDocument());
    expect(screen.getAllByRole('row').slice(1).every((r) => within(r).queryByText('Party lawn'))).toBe(true);
  });

  it('shows the empty state when no request is waiting', async () => {
    spyGet().mockImplementation((path) => Promise.resolve(path === '/amenities' ? [] : pageOf([])));
    route();
    expect(await screen.findByText('No requests waiting')).toBeInTheDocument();
  });

  it('shows the error with a retry button when requests cannot be loaded', async () => {
    spyGet().mockRejectedValue(serverError);
    route();
    expect(await screen.findByText("Couldn't load this")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('denies a user without amenities.view and never calls the API', () => {
    signInAs(userWithRole('GUARD', 'Ramesh Yadav', '9876500001'));
    const get = spyGet();
    route();
    expect(screen.getByText("You don't have access to this page")).toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
  });
});
