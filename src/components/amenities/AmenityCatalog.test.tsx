// Amenities tab: catalogue CRUD, slot preview, deactivate vs delete, blocked dates.
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AmenitiesPage } from '../../pages/AmenitiesPage';
import { signInAs, userWithRole } from '../../test/fakeAuth';
import { renderPage } from '../../test/render';

vi.mock('../../auth/AuthContext', () => import('../../test/fakeAuth'));

const route = () => renderPage(<AmenitiesPage />, '/amenities?tab=amenities');
function rowOf(name: string) {
  const row = screen.getByText(name).closest('tr');
  if (!row) throw new Error(`No row for ${name}`);
  return row;
}
const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

describe('AmenityCatalog', () => {
  beforeEach(() => signInAs(userWithRole('SOCIETY_ADMIN')));

  it('lists amenities with hours, slots, capacity, window, charge and status', async () => {
    route();
    await screen.findByText('Clubhouse hall');
    const tennis = rowOf('Tennis court');
    expect(within(tennis).getByText('06:00–21:00 · 60 min slots')).toBeInTheDocument();
    expect(within(tennis).getByText('Closed Mon')).toBeInTheDocument();
    expect(within(tennis).getByText('4 people')).toBeInTheDocument();
    expect(within(tennis).getByText('7 days')).toBeInTheDocument();
    expect(within(tennis).getByText('₹200.00 / slot')).toBeInTheDocument();
    expect(within(rowOf('Mini theatre')).getByText('Inactive')).toBeInTheDocument();
  });

  it('offers Delete only for an amenity that was never booked; booked ones can only be deactivated', async () => {
    const user = userEvent.setup();
    route();
    await screen.findByText('Clubhouse hall');
    expect(within(rowOf('Clubhouse hall')).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();

    await user.click(within(rowOf('Clubhouse hall')).getByRole('button', { name: 'Deactivate' }));
    const confirm = screen.getByRole('dialog', { name: 'Deactivate Clubhouse hall?' });
    expect(within(confirm).getByText(/1 upcoming approved booking stay booked/)).toBeInTheDocument();
    await user.click(within(confirm).getByRole('button', { name: 'Deactivate' }));
    await waitFor(() => expect(within(rowOf('Clubhouse hall')).getByText('Inactive')).toBeInTheDocument());

    await user.click(within(rowOf('Mini theatre')).getByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Delete Mini theatre?' })).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByText('Mini theatre')).not.toBeInTheDocument());
  });

  it('creates an amenity: previews its slots, shows server validation, then saves', async () => {
    const user = userEvent.setup();
    route();
    await screen.findByText('Clubhouse hall');
    await user.click(screen.getByRole('button', { name: 'New amenity' }));
    const dialog = screen.getByRole('dialog', { name: 'New amenity' });

    await user.type(within(dialog).getByLabelText('Name'), 'Squash court');
    fireEvent.change(within(dialog).getByLabelText('Opens at'), { target: { value: '06:00' } });
    fireEvent.change(within(dialog).getByLabelText('Closes at'), { target: { value: '08:00' } });
    await user.clear(within(dialog).getByLabelText('Slot length'));
    await user.type(within(dialog).getByLabelText('Slot length'), '45');
    expect(within(within(dialog).getByRole('list', { name: 'Booking slots' })).getAllByRole('listitem').map((li) => li.textContent))
      .toEqual(['06:00–06:45', '06:45–07:30']);

    await user.clear(within(dialog).getByLabelText('Charge per slot'));
    await user.type(within(dialog).getByLabelText('Charge per slot'), '12.345');
    await user.click(within(dialog).getByRole('button', { name: 'Add amenity' }));
    expect(await within(dialog).findByText('Enter an amount from 0 to 100000, up to 2 decimals')).toBeInTheDocument();

    await user.clear(within(dialog).getByLabelText('Charge per slot'));
    await user.type(within(dialog).getByLabelText('Charge per slot'), '150');
    await user.click(within(dialog).getByRole('button', { name: 'Add amenity' }));
    expect(await screen.findByText('Squash court saved')).toBeInTheDocument();
    const row = await waitFor(() => rowOf('Squash court'));
    expect(within(row).getByText('₹150.00 / slot')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('blocks a date, refuses one with approved bookings, and unblocks', async () => {
    const user = userEvent.setup();
    route();
    await screen.findByText('Clubhouse hall');
    await user.click(within(rowOf('Clubhouse hall')).getByRole('button', { name: 'Blocked dates' }));
    const dialog = screen.getByRole('dialog', { name: 'Blocked dates · Clubhouse hall' });
    expect(within(dialog).getByText('· Annual maintenance')).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText('Blocked date'), { target: { value: inDays(3) } });
    await user.type(within(dialog).getByLabelText('Reason'), 'Deep cleaning');
    await user.click(within(dialog).getByRole('button', { name: 'Block date' }));
    expect(await screen.findByText('1 approved booking is on this date. Reject or move them first.')).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText('Blocked date'), { target: { value: inDays(4) } });
    await user.click(within(dialog).getByRole('button', { name: 'Block date' }));
    expect(await within(dialog).findByText('· Deep cleaning')).toBeInTheDocument();

    await user.click(within(dialog).getAllByRole('button', { name: /^Unblock/ })[0]);
    await waitFor(() => expect(within(dialog).queryByText('· Deep cleaning')).not.toBeInTheDocument());
  });
});
