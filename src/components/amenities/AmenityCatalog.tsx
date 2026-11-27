import { useState } from 'react';
import { WEEKDAY_LABELS, useAmenities, useDeleteAmenity, useSetAmenityActive } from '../../api/amenities';
import { fmtMoney, isZeroMoney } from '../../api/parkingApi';
import type { Amenity } from '../../api/types/amenities';
import { useAuth } from '../../auth/AuthContext';
import { can } from '../../utils/permissions';
import { Button, DataTable, EmptyState, ErrorState, Spinner, StatusBadge, useConfirm, type Column } from '../ui';
import { AmenityFormModal } from './AmenityForm';
import { BlackoutsModal } from './BlackoutsModal';

/** Amenity list with create / edit / blocked dates / activate-deactivate, and delete only when never booked. */
export function AmenityCatalog() {
  const { user } = useAuth();
  const amenities = useAmenities();
  const setActive = useSetAmenityActive();
  const remove = useDeleteAmenity();
  const { confirm, dialog } = useConfirm();
  const [editing, setEditing] = useState<Amenity | 'new' | null>(null);
  const [blackoutsFor, setBlackoutsFor] = useState<string | null>(null);
  const mayManage = can(user, 'amenities.manage');

  const deactivate = async (a: Amenity) => {
    const note = a.upcomingBookings
      ? `Residents can no longer book it. Its ${a.upcomingBookings} upcoming approved booking${a.upcomingBookings === 1 ? '' : 's'} stay booked; reject them separately if needed.`
      : 'Residents can no longer book it. Its booking history is kept.';
    if (await confirm(`Deactivate ${a.name}?`, note, { confirm: 'Deactivate', danger: true })) setActive.mutate({ amenity: a, active: false });
  };
  const askDelete = async (a: Amenity) => {
    if (await confirm(`Delete ${a.name}?`, 'It has never been booked, so it is removed completely.', { confirm: 'Delete', danger: true })) remove.mutate(a);
  };

  const columns: Column<Amenity>[] = [
    { key: 'name', header: 'Amenity', render: (a) => <div><strong>{a.name}</strong>{a.description && <div className="muted small">{a.description}</div>}</div> },
    {
      key: 'hours', header: 'Hours & slots', render: (a) => (
        <div>{a.openTime}–{a.closeTime} · {a.slotMinutes} min slots
          <div className="muted small">{a.closedWeekdays.length ? `Closed ${a.closedWeekdays.map((d) => WEEKDAY_LABELS[d]).join(', ')}` : 'Open every day'}</div>
        </div>),
    },
    { key: 'capacity', header: 'Capacity', render: (a) => `${a.capacity} people` },
    { key: 'window', header: 'Book ahead', render: (a) => `${a.advanceBookingDays} days` },
    { key: 'charge', header: 'Charge', render: (a) => (isZeroMoney(a.charge) ? 'Free' : `${fmtMoney(a.charge)} / slot`) },
    { key: 'bookings', header: 'Bookings', render: (a) => <div>{a.upcomingBookings} upcoming<div className="muted small">{a.totalBookings} in total · {a.blackouts.length} blocked dates</div></div> },
    { key: 'status', header: 'Status', render: (a) => <StatusBadge status={a.active ? 'ACTIVE' : 'INACTIVE'} /> },
    {
      key: 'actions', header: '', render: (a) => mayManage && (
        <div className="row gap-xs wrap">
          <Button variant="ghost" icon="edit" onClick={() => setEditing(a)}>Edit</Button>
          <Button variant="ghost" onClick={() => setBlackoutsFor(a.id)}>Blocked dates</Button>
          {a.active
            ? <Button variant="ghost" onClick={() => void deactivate(a)}>Deactivate</Button>
            : <Button variant="ghost" onClick={() => setActive.mutate({ amenity: a, active: true })}>Activate</Button>}
          {a.totalBookings === 0 && <Button variant="ghost" icon="trash" onClick={() => void askDelete(a)}>Delete</Button>}
        </div>
      ),
    },
  ];

  return (
    <>
      {mayManage && <div className="toolbar"><Button variant="primary" icon="plus" className="grow-end" onClick={() => setEditing('new')}>New amenity</Button></div>}
      {amenities.isLoading ? <Spinner /> : !amenities.data ? <ErrorState error={amenities.error} onRetry={() => amenities.refetch()} /> : (
        <DataTable columns={columns} rows={amenities.data} empty={<EmptyState icon="building" title="No amenities yet">Add the clubhouse, courts or lawns residents can book.</EmptyState>} />
      )}
      {editing && <AmenityFormModal amenity={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {blackoutsFor && <BlackoutsModal amenityId={blackoutsFor} onClose={() => setBlackoutsFor(null)} />}
      {dialog}
    </>
  );
}
