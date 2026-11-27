import { useState } from 'react';
import { BOOKING_STATUS_LABELS, useAmenities, useApproveBooking, useBookings, useRejectBooking } from '../../api/amenities';
import { fmtMoney, isZeroMoney } from '../../api/parkingApi';
import { BOOKING_STATUSES, REASON_MAX, type AmenityBooking, type BookingStatus } from '../../api/types/amenities';
import { useAuth } from '../../auth/AuthContext';
import { fmtDate, fmtRelative } from '../../format';
import { can } from '../../utils/permissions';
import { Button, EmptyState, Field, Modal, PagedTable, Select, StatusBadge, Tabs, Textarea, fieldErrors, type Column } from '../ui';

const STATUS_TABS: { value: BookingStatus | ''; label: string }[] = [
  ...BOOKING_STATUSES.map((s) => ({ value: s, label: BOOKING_STATUS_LABELS[s] })), { value: '', label: 'All' },
];

function RejectModal({ booking, onClose }: { booking: AmenityBooking; onClose: () => void }) {
  const reject = useRejectBooking();
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const error = touched && !reason.trim() ? 'Tell the resident why' : fieldErrors(reject.error).reason;
  const submit = () => {
    setTouched(true);
    if (reason.trim()) reject.mutate({ booking, reason: reason.trim() }, { onSuccess: onClose });
  };
  return (
    <Modal title={`Reject booking for ${booking.flat.label}?`} onClose={onClose} footer={<>
      <Button onClick={onClose}>Keep</Button>
      <Button variant="danger" loading={reject.isPending} onClick={submit}>Reject booking</Button>
    </>}>
      <p className="muted">{booking.amenity.name}, {fmtDate(booking.date)} {booking.startTime}–{booking.endTime}. The resident sees this reason.</p>
      <Field label="Reason" error={error} hint={`Required · up to ${REASON_MAX} characters`}>
        <Textarea rows={3} maxLength={REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason" />
      </Field>
    </Modal>
  );
}

/** Booking requests to approve or reject. A request whose slot is already booked cannot be approved. */
export function BookingQueue() {
  const { user } = useAuth();
  const [status, setStatus] = useState<BookingStatus | ''>('PENDING');
  const [amenityId, setAmenityId] = useState('');
  const amenities = useAmenities();
  const { query, setPage } = useBookings({ status, amenityId });
  const approve = useApproveBooking();
  const [rejecting, setRejecting] = useState<AmenityBooking | null>(null);
  const mayDecide = can(user, 'amenities.decide');

  const columns: Column<AmenityBooking>[] = [
    { key: 'amenity', header: 'Amenity', render: (b) => <strong>{b.amenity.name}</strong> },
    { key: 'slot', header: 'Date & slot', render: (b) => <div>{fmtDate(b.date)}<div className="muted small">{b.startTime}–{b.endTime}</div></div> },
    { key: 'flat', header: 'Flat', render: (b) => <div>{b.flat.label}<div className="muted small">{b.bookedBy.name}</div></div> },
    { key: 'guests', header: 'Guests', render: (b) => <div>{b.guests}{b.purpose && <div className="muted small">{b.purpose}</div>}</div> },
    { key: 'charge', header: 'Charge', render: (b) => (isZeroMoney(b.charge) ? 'Free' : fmtMoney(b.charge)) },
    { key: 'requested', header: 'Requested', render: (b) => fmtRelative(b.requestedAt) },
    {
      key: 'status', header: 'Status', render: (b) => (
        <div>
          <StatusBadge status={b.status} label={BOOKING_STATUS_LABELS[b.status]} />
          {b.conflictsWith && <div className="small tone-text-critical">Slot already booked</div>}
          {b.rejectionReason && <div className="muted small">{b.rejectionReason}</div>}
        </div>),
    },
    {
      key: 'actions', header: '', render: (b) => mayDecide && b.status === 'PENDING' && (
        <div className="row gap-xs">
          <Button variant="primary" disabled={!!b.conflictsWith} title={b.conflictsWith ? 'Another approved booking holds this slot' : undefined}
            loading={approve.isPending && approve.variables?.id === b.id} onClick={() => approve.mutate(b)}>Approve</Button>
          <Button onClick={() => setRejecting(b)}>Reject</Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="toolbar">
        <Tabs value={status} onChange={setStatus} options={STATUS_TABS} />
        <div className="grow-end">
          <Select value={amenityId} onChange={(e) => setAmenityId(e.target.value)} placeholder="All amenities" aria-label="Amenity"
            options={(amenities.data ?? []).map((a) => ({ value: a.id, label: a.name }))} />
        </div>
      </div>
      <PagedTable query={query} columns={columns} onPage={setPage}
        empty={<EmptyState icon="inbox" title={status === 'PENDING' ? 'No requests waiting' : 'No bookings here'} />} />
      {rejecting && <RejectModal booking={rejecting} onClose={() => setRejecting(null)} />}
    </>
  );
}
