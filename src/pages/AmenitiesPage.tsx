import { useUrlTab } from '../api/parkingApi';
import { AmenityCatalog } from '../components/amenities/AmenityCatalog';
import { BookingQueue } from '../components/amenities/BookingQueue';
import { Card, PageHeader, Tabs } from '../components/ui';

const TABS = ['bookings', 'amenities'] as const;

/** Amenity administration: the booking queue and the amenity catalogue (hours, slots, charges, blocked dates). */
export function AmenitiesPage() {
  const [tab, setTab] = useUrlTab(TABS, 'bookings');
  return (
    <>
      <PageHeader title="Amenities" subtitle="Approve resident bookings and manage what can be booked, when and for how much." />
      <Card pad={false}>
        <div className="toolbar">
          <Tabs value={tab} onChange={setTab} options={[{ value: 'bookings', label: 'Booking requests' }, { value: 'amenities', label: 'Amenities' }]} />
        </div>
        {tab === 'bookings' ? <BookingQueue /> : <AmenityCatalog />}
      </Card>
    </>
  );
}
