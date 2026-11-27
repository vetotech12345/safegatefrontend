// In-browser stand-in for the Spring Boot API, used when VITE_USE_MOCK=true.
// Data mirrors the backend's dev seed (Greenwood Residency). State resets on page reload.
import { ApiError } from '../api/errors';
import type {
  AuditLog, Complaint, ComplaintStatus, CurrentUser, Delivery, DeliveryCategory, DeliveryStatus, Flat, FlatRef, Gate,
  Guard, Notice, NoticeRequest, Page, Resident, Staff, TimelineEvent, Tower, Visitor, VisitorStatus, VisitorType,
} from '../api/types';
import { LAKEVIEW, PALM_GROVE, registerParkingMocks } from './parkingData';
import { registerSosMocks } from './sosData';
import { registerCommunityMocks } from './communityData';
import { registerPassesMocks } from './passesData';
import { registerAmenitiesMocks } from './amenitiesData';
import { registerBillingMocks } from './billingData';

type Q = Record<string, string | number | boolean | null | undefined>;

class MockError extends Error {
  constructor(public status: number, public code: string, message: string, public errors: { field: string; message: string }[] = []) {
    super(message);
  }
}

// ---------- helpers
let seed = 42;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
const uuid = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(rand() * 16);
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
const now = () => new Date();
const iso = (d: Date) => d.toISOString();
const minutesAgo = (m: number) => iso(new Date(Date.now() - m * 60000));
const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => localDate(now());
const ev = (title: string, at: string, actor: string | null, status: string | null, description: string | null = null): TimelineEvent =>
  ({ title, at, actor, status, description });

function paginate<T>(items: T[], q: Q): Page<T> {
  const size = Math.min(Number(q.size ?? 20) || 20, 100);
  const number = Number(q.page ?? 0) || 0;
  const content = items.slice(number * size, number * size + size);
  const totalPages = Math.max(1, Math.ceil(items.length / size));
  return {
    content, number, size, totalElements: items.length, totalPages, first: number === 0,
    last: number >= totalPages - 1, numberOfElements: content.length, empty: content.length === 0,
  };
}
const matches = (q: Q, ...fields: (string | null | undefined)[]) => {
  const term = String(q.q ?? '').trim().toLowerCase();
  return !term || fields.some((f) => f?.toLowerCase().includes(term));
};
const byNewest = <T,>(key: (t: T) => string) => (a: T, b: T) => key(b).localeCompare(key(a));

// ---------- seed data
const SOCIETY_ID = 'f45efde6-558c-4cc0-89be-b8fa1370d453';
const SOCIETY_NAME = 'Greenwood Residency';

const admins: Record<string, CurrentUser> = {
  '9876500100': {
    id: uuid(), name: 'Anita Desai', mobile: '9876500100', countryCode: '+91', email: 'office@greenwood.example',
    role: 'SOCIETY_ADMIN', roles: ['SOCIETY_ADMIN'], status: 'ACTIVE', activeSocietyId: SOCIETY_ID,
    memberships: [{ societyId: SOCIETY_ID, societyName: SOCIETY_NAME, role: 'SOCIETY_ADMIN', status: 'ACTIVE' }],
  },
  '9876500000': {
    id: uuid(), name: 'Platform Admin', mobile: '9876500000', countryCode: '+91', email: null,
    role: 'SUPER_ADMIN', roles: ['SUPER_ADMIN'], status: 'ACTIVE', activeSocietyId: SOCIETY_ID,
    memberships: [{ societyId: SOCIETY_ID, societyName: SOCIETY_NAME, role: 'SOCIETY_ADMIN', status: 'ACTIVE' }],
  },
  // Mock only: admin of three societies, to try the society switcher. Only the vehicle & parking module (and the
  // flat list) is society-aware in demo mode; other modules show Greenwood sample data for every society.
  '9876500101': {
    id: '0b8c5e2f-3d41-4a6e-9f7b-1c2d3e4f5a6b', name: 'Vikram Shah', mobile: '9876500101', countryCode: '+91', email: null,
    role: 'SOCIETY_ADMIN', roles: ['SOCIETY_ADMIN'], status: 'ACTIVE', activeSocietyId: SOCIETY_ID,
    memberships: [
      { societyId: SOCIETY_ID, societyName: SOCIETY_NAME, role: 'SOCIETY_ADMIN', status: 'ACTIVE' },
      { societyId: LAKEVIEW.id, societyName: LAKEVIEW.name, role: 'SOCIETY_ADMIN', status: 'ACTIVE' },
      { societyId: PALM_GROVE.id, societyName: PALM_GROVE.name, role: 'SOCIETY_ADMIN', status: 'ACTIVE' },
    ],
  },
};
const otherUsers: Record<string, string> = {
  '9876543210': 'resident', '9876500004': 'resident', '9876500002': 'resident',
  '9876500001': 'guard', '9876500003': 'guard', '9876500009': 'inactive',
};

const towers: Tower[] = ['A', 'B', 'C'].map((code) => ({
  id: uuid(), societyId: SOCIETY_ID, code, name: `Tower ${code}`, floorCount: 14, status: 'ACTIVE', wings: [],
  createdAt: '2026-01-10T06:00:00Z',
}));

const flats: Flat[] = [];
for (const t of towers) {
  for (let floor = 1; floor <= 14; floor++) {
    for (let unit = 1; unit <= 4; unit++) {
      const flatNumber = `${floor}${String(unit).padStart(2, '0')}`;
      flats.push({
        id: uuid(), societyId: SOCIETY_ID, towerId: t.id, towerCode: t.code, towerName: t.name, wingId: null,
        wingName: null, floorNumber: floor, flatNumber, label: `${t.code}-${flatNumber}`,
        flatType: unit <= 2 ? '3BHK' : '2BHK', areaSqft: unit <= 2 ? 1450 : 1080, status: 'ACTIVE', occupants: [],
        createdAt: '2026-01-10T06:00:00Z',
      });
    }
  }
}
const flatByLabel = (label: string) => flats.find((f) => f.label === label)!;
const refOf = (f: Flat): FlatRef => ({ id: f.id, tower: f.towerCode, wing: f.wingName, number: f.flatNumber, label: f.label });

function mkResident(name: string, mobile: string, label: string, occupancy: 'OWNER' | 'TENANT', status: Resident['status'], startDate: string): Resident {
  return {
    id: uuid(), userId: uuid(), name, mobile, email: null, flat: refOf(flatByLabel(label)), occupancy, status,
    primary: true, startDate, endDate: null, endReason: null, approvedAt: status === 'ACTIVE' ? `${startDate}T09:00:00Z` : null,
    createdAt: `${startDate}T08:00:00Z`, familyMembers: [],
  };
}
const residents: Resident[] = [
  { ...mkResident('Aarav Mehta', '9876543210', 'A-1204', 'OWNER', 'ACTIVE', '2023-04-01'), email: 'aarav.mehta@example.com',
    familyMembers: [
      { id: uuid(), flatId: '', name: 'Priya Mehta', relation: 'Spouse', mobile: '9876543211' },
      { id: uuid(), flatId: '', name: 'Kabir Mehta', relation: 'Son', mobile: null },
    ] },
  mkResident('Neha Sharma', '9876500004', 'B-703', 'OWNER', 'ACTIVE', '2024-02-15'),
  mkResident('Rohan Gupta', '9876500011', 'C-304', 'TENANT', 'ACTIVE', '2025-07-01'),
  mkResident('Kavya Rao', '9876500012', 'A-802', 'OWNER', 'ACTIVE', '2022-11-20'),
  mkResident('Ishaan Verma', '9876500002', 'B-402', 'TENANT', 'PENDING', '2026-11-01'),
  mkResident('Meera Pillai', '9876500013', 'C-1101', 'TENANT', 'PENDING', '2026-11-08'),
];

const gates: Gate[] = [
  { id: 'dab27e86-f470-4475-905a-77c187ea3c7b', societyId: SOCIETY_ID, name: 'Main Gate', gateType: 'MAIN', status: 'ACTIVE', createdAt: '2026-01-10T06:00:00Z' },
  { id: uuid(), societyId: SOCIETY_ID, name: 'Service Gate', gateType: 'SERVICE', status: 'ACTIVE', createdAt: '2026-01-10T06:00:00Z' },
];
const assignment = (gate: Gate, name: string, start: string, end: string) => ({
  id: uuid(), gate: { id: gate.id, name: gate.name }, shiftName: name, shiftStart: start, shiftEnd: end,
  shiftLabel: `${name} · ${start} – ${end}`, active: true, validFrom: '2026-01-10T06:00:00Z', validUntil: null,
});
const guards: Guard[] = [
  { id: uuid(), societyId: SOCIETY_ID, userId: uuid(), name: 'Ramesh Yadav', mobile: '9876500001', employeeCode: 'GW-G-01',
    agencyName: 'Shield Security', status: 'ACTIVE', onDuty: true, dutyChangedAt: minutesAgo(190),
    permissions: ['VISITOR_ENTRY', 'DELIVERY_ENTRY', 'STAFF_ATTENDANCE', 'VEHICLE_ENTRY'], assignment: assignment(gates[0], 'Day shift', '08:00', '20:00'),
    createdAt: '2026-01-10T06:00:00Z' },
  { id: uuid(), societyId: SOCIETY_ID, userId: uuid(), name: 'Suresh Patil', mobile: '9876500003', employeeCode: 'GW-G-02',
    agencyName: 'Shield Security', status: 'ACTIVE', onDuty: false, dutyChangedAt: minutesAgo(600),
    permissions: ['VISITOR_ENTRY', 'DELIVERY_ENTRY'], assignment: assignment(gates[1], 'Night shift', '20:00', '08:00'),
    createdAt: '2026-01-10T06:00:00Z' },
];

const staff: Staff[] = [
  { id: uuid(), name: 'Ramu Prasad', mobile: '9123456781', category: 'DRIVER', photoUrl: null, assignedFlats: [refOf(flatByLabel('A-1204'))],
    inside: true, lastCheckInAt: minutesAgo(95), lastCheckOutAt: minutesAgo(60 * 20), workingSince: '2023-04-01', passNumber: 'GR-S-1022', status: 'ACTIVE' },
  { id: uuid(), name: 'Sunita Devi', mobile: '9123456782', category: 'MAID', photoUrl: null,
    assignedFlats: [refOf(flatByLabel('A-1204')), refOf(flatByLabel('B-703'))], inside: false, lastCheckInAt: minutesAgo(300),
    lastCheckOutAt: minutesAgo(180), workingSince: '2024-06-12', passNumber: 'GR-S-1023', status: 'ACTIVE' },
  { id: uuid(), name: 'Lakshmi Iyer', mobile: '9123456783', category: 'COOK', photoUrl: null, assignedFlats: [refOf(flatByLabel('C-304'))],
    inside: false, lastCheckInAt: minutesAgo(60 * 26), lastCheckOutAt: minutesAgo(60 * 23), workingSince: '2025-08-01', passNumber: 'GR-S-1024', status: 'ACTIVE' },
  { id: uuid(), name: 'Manoj Kumar', mobile: '9123456784', category: 'CLEANER', photoUrl: null, assignedFlats: [],
    inside: false, lastCheckInAt: null, lastCheckOutAt: null, workingSince: '2025-01-05', passNumber: 'GR-S-1025', status: 'INACTIVE' },
];

const occupiedLabels = residents.map((r) => r.flat.label);
const visitorNames = ['Vikram Iyer', 'Meera Nair', 'Sanjay Kulkarni', 'Pooja Shah', 'Arjun Reddy', 'Divya Menon', 'Farhan Ali',
  'Sneha Joshi', 'Rahul Bose', 'Tanvi Kapoor', 'Nikhil Jain', 'Ayesha Khan', 'Kunal Bhatt', 'Ritika Sen'];
const visitorTypes: VisitorType[] = ['GUEST', 'GUEST', 'FAMILY', 'SERVICE', 'CAB', 'GUEST', 'OTHER'];
const purposes: Record<VisitorType, string> = {
  GUEST: 'Social visit', FAMILY: 'Family visit', SERVICE: 'AC repair', DELIVERY: 'Delivery', CAB: 'Pickup', OTHER: 'Meeting',
};

const visitors: Visitor[] = [];
function mkVisitor(minsAgo: number, status: VisitorStatus): Visitor {
  const type = pick(visitorTypes);
  const flat = flatByLabel(pick(occupiedLabels.slice(0, 4)));
  const invited = status === 'PRE_APPROVED' || (status !== 'PENDING' && rand() < 0.3);
  const requestedAt = minutesAgo(minsAgo);
  const gate = gates[rand() < 0.75 ? 0 : 1];
  const history: TimelineEvent[] = [ev(invited ? 'Invite created' : `Request created at ${gate.name}`, requestedAt, invited ? 'Aarav Mehta' : 'Ramesh Yadav', invited ? 'PRE_APPROVED' : 'PENDING')];
  const decided = status !== 'PENDING' && status !== 'PRE_APPROVED' && status !== 'EXPIRED' && status !== 'CANCELLED';
  const entered = status === 'CHECKED_IN' || status === 'CHECKED_OUT';
  if (decided && !invited) history.push(ev(status === 'REJECTED' ? 'Rejected by resident' : 'Approved by resident', minutesAgo(minsAgo - 2), 'Aarav Mehta', status === 'REJECTED' ? 'REJECTED' : 'APPROVED'));
  if (entered) history.push(ev('Entered the premises', minutesAgo(minsAgo - 4), 'Ramesh Yadav', 'CHECKED_IN'));
  if (status === 'CHECKED_OUT') history.push(ev('Left the premises', minutesAgo(Math.max(1, minsAgo - 70)), 'Ramesh Yadav', 'CHECKED_OUT'));
  return {
    id: uuid(), name: pick(visitorNames), mobile: `98${Math.floor(10000000 + rand() * 89999999)}`, type, photoUrl: null,
    flat: refOf(flat), gate: invited && !entered ? null : { id: gate.id, name: gate.name }, purpose: purposes[type], status,
    source: invited ? 'INVITATION' : 'WALK_IN', requestedAt, decidedAt: decided ? minutesAgo(minsAgo - 2) : null,
    decidedBy: decided ? 'Aarav Mehta' : null, rejectionReason: status === 'REJECTED' ? 'Not expecting anyone' : null,
    entryAt: entered ? minutesAgo(minsAgo - 4) : null, exitAt: status === 'CHECKED_OUT' ? minutesAgo(Math.max(1, minsAgo - 70)) : null,
    vehicleNumber: rand() < 0.4 ? `MH12${String.fromCharCode(65 + Math.floor(rand() * 26))}${String.fromCharCode(65 + Math.floor(rand() * 26))}${1000 + Math.floor(rand() * 8999)}` : null,
    createdBy: invited ? 'Aarav Mehta' : 'Ramesh Yadav', passCode: invited ? String(100000 + Math.floor(rand() * 899999)) : null,
    validFrom: invited ? requestedAt : null, validUntil: invited ? minutesAgo(minsAgo - 240) : null, guestCount: invited ? 1 + Math.floor(rand() * 3) : 1,
    history,
  };
}
// today
visitors.push(mkVisitor(12, 'PENDING'), mkVisitor(40, 'CHECKED_IN'), mkVisitor(85, 'CHECKED_IN'), mkVisitor(130, 'CHECKED_OUT'),
  mkVisitor(200, 'REJECTED'), mkVisitor(-60, 'PRE_APPROVED'), mkVisitor(260, 'CHECKED_OUT'));
// last 30 days
for (let day = 1; day <= 30; day++) {
  const n = 3 + Math.floor(rand() * 7) + (new Date(Date.now() - day * 864e5).getDay() % 6 === 0 ? 4 : 0);
  for (let i = 0; i < n; i++) {
    const r = rand();
    visitors.push(mkVisitor(day * 1440 + Math.floor(rand() * 600), r < 0.78 ? 'CHECKED_OUT' : r < 0.88 ? 'REJECTED' : r < 0.95 ? 'EXPIRED' : 'CANCELLED'));
  }
}
visitors.sort(byNewest((v) => v.requestedAt));

const companies: Record<DeliveryCategory, string[]> = {
  FOOD: ['QuickBite', 'TiffinBox'], GROCERY: ['FreshCart', 'DailyBasket'], COURIER: ['BlueDart', 'DTDC'], ECOMMERCE: ['ShopKart', 'Amazon'], OTHER: ['Local vendor'],
};
const deliveries: Delivery[] = [];
function mkDelivery(minsAgo: number, status: DeliveryStatus): Delivery {
  const category = pick<DeliveryCategory>(['FOOD', 'FOOD', 'GROCERY', 'COURIER', 'ECOMMERCE', 'ECOMMERCE', 'OTHER']);
  const requiresApproval = category === 'FOOD' || category === 'OTHER';
  const requestedAt = minutesAgo(minsAgo);
  const entered = status === 'ENTERED' || status === 'COMPLETED';
  return {
    id: uuid(), category, company: pick(companies[category]), agentName: pick(['Arjun', 'Imran', 'Sachin', 'Deepak', 'Ravi']),
    agentMobile: `90${Math.floor(10000000 + rand() * 89999999)}`, flat: refOf(flatByLabel(pick(occupiedLabels.slice(0, 4)))),
    gate: { id: gates[0].id, name: gates[0].name }, status, requestedAt, requiresApproval,
    decidedAt: status === 'PENDING' ? null : minutesAgo(minsAgo - 1), decidedBy: status === 'PENDING' ? null : requiresApproval ? 'Aarav Mehta' : 'Auto-approved',
    entryAt: entered ? minutesAgo(minsAgo - 2) : null, exitAt: status === 'COMPLETED' ? minutesAgo(Math.max(1, minsAgo - 12)) : null,
    packageCount: 1 + Math.floor(rand() * 2), notes: null,
    history: [ev('Arrived at Main Gate', requestedAt, 'Ramesh Yadav', 'PENDING')],
  };
}
deliveries.push(mkDelivery(8, 'PENDING'), mkDelivery(25, 'ENTERED'), mkDelivery(70, 'COMPLETED'), mkDelivery(150, 'LEFT_AT_GATE'));
for (let day = 1; day <= 30; day++) {
  const n = 2 + Math.floor(rand() * 6);
  for (let i = 0; i < n; i++) {
    const r = rand();
    deliveries.push(mkDelivery(day * 1440 + Math.floor(rand() * 600), r < 0.8 ? 'COMPLETED' : r < 0.9 ? 'LEFT_AT_GATE' : 'REJECTED'));
  }
}
deliveries.sort(byNewest((d) => d.requestedAt));

let ticket = 1000;
function mkComplaint(title: string, category: Complaint['category'], label: string, raisedBy: string, daysAgo: number, status: ComplaintStatus, description: string): Complaint {
  const createdAt = minutesAgo(daysAgo * 1440);
  const history = [ev('Complaint raised', createdAt, raisedBy, 'OPEN')];
  if (status !== 'OPEN') history.push(ev('In progress', minutesAgo(daysAgo * 1440 - 180), 'Society Office', 'IN_PROGRESS', 'Technician assigned'));
  if (status === 'RESOLVED' || status === 'CLOSED') history.push(ev('Resolved', minutesAgo(daysAgo * 1440 - 1500), 'Society Office', 'RESOLVED'));
  if (status === 'CLOSED') history.push(ev('Closed', minutesAgo(daysAgo * 1440 - 2000), raisedBy, 'CLOSED'));
  return {
    id: uuid(), ticketNumber: `CMP-${++ticket}`, category, title, description, attachments: [], createdAt,
    updatedAt: history[history.length - 1].at, status, adminRemarks: status === 'OPEN' ? null : 'Technician assigned',
    flat: refOf(flatByLabel(label)), raisedBy: { id: uuid(), name: raisedBy }, assignedTo: null,
    resolvedAt: status === 'RESOLVED' || status === 'CLOSED' ? minutesAgo(daysAgo * 1440 - 1500) : null,
    closedAt: status === 'CLOSED' ? minutesAgo(daysAgo * 1440 - 2000) : null, history, comments: [],
  };
}
const complaints: Complaint[] = [
  mkComplaint('Lift stuck on floor 12', 'LIFT', 'A-1204', 'Aarav Mehta', 1, 'IN_PROGRESS', 'The lift in Tower A stops between floors 11 and 12.'),
  mkComplaint('Water leakage in bathroom ceiling', 'PLUMBING', 'B-703', 'Neha Sharma', 0, 'OPEN', 'Water drips from the ceiling of the master bathroom since morning.'),
  mkComplaint('Corridor lights not working', 'ELECTRICAL', 'C-304', 'Rohan Gupta', 3, 'OPEN', 'All corridor lights on the 3rd floor of Tower C are off.'),
  mkComplaint('Unknown car in my parking slot', 'PARKING', 'A-802', 'Kavya Rao', 6, 'RESOLVED', 'A white sedan has been parked in slot A-802 for two days.'),
  mkComplaint('Gym treadmill broken', 'AMENITIES', 'A-1204', 'Aarav Mehta', 12, 'CLOSED', 'The second treadmill in the gym shows an error and stops.'),
  mkComplaint('Garbage not collected', 'HOUSEKEEPING', 'B-703', 'Neha Sharma', 18, 'CLOSED', 'Garbage was not collected from the 7th floor for two days.'),
];
complaints.sort(byNewest((c) => c.createdAt));

const notices: Notice[] = [
  { id: uuid(), title: 'Water supply interruption on Saturday', body: 'Water supply will be off from 10:00 to 14:00 on Saturday for tank cleaning. Please store water in advance.',
    category: 'MAINTENANCE', publishedAt: minutesAgo(1440), postedBy: 'Society Office', important: true, read: true, audience: 'All residents',
    audienceType: 'RESIDENTS', towerIds: [], status: 'PUBLISHED', attachments: [], createdAt: minutesAgo(1500), updatedAt: minutesAgo(1440) },
  { id: uuid(), title: 'Diwali celebration in the clubhouse', body: 'Join us for the Diwali get-together on Friday at 19:00 in the clubhouse. Snacks and music for all ages.',
    category: 'EVENT', publishedAt: minutesAgo(4320), postedBy: 'Cultural Committee', important: false, read: true, audience: 'Everyone',
    audienceType: 'ALL', towerIds: [], status: 'PUBLISHED', attachments: [], createdAt: minutesAgo(4400), updatedAt: minutesAgo(4320) },
  { id: uuid(), title: 'Fire drill for guards', body: 'All guards must attend the fire drill at the main gate on Monday at 11:00.',
    category: 'SAFETY', publishedAt: minutesAgo(8640), postedBy: 'Society Office', important: true, read: true, audience: 'Security guards',
    audienceType: 'GUARDS', towerIds: [], status: 'PUBLISHED', attachments: [], createdAt: minutesAgo(8700), updatedAt: minutesAgo(8640) },
  { id: uuid(), title: 'Maintenance charges for Q4', body: 'Draft: quarterly maintenance charges are due by 15 December. Details to follow.',
    category: 'FINANCE', publishedAt: null, postedBy: 'Treasurer', important: false, read: false, audience: 'All residents',
    audienceType: 'RESIDENTS', towerIds: [], status: 'DRAFT', attachments: [], createdAt: minutesAgo(120), updatedAt: minutesAgo(120) },
];

const audit: AuditLog[] = [];
function log(action: string, entityType: string, entityId: string | null, summary: string, actor = 'Anita Desai', at = iso(now()), societyId = SOCIETY_ID) {
  audit.unshift({ id: uuid(), societyId, actorUserId: null, actorName: actor, action, entityType, entityId, summary,
    details: null, ipAddress: '10.0.0.12', occurredAt: at });
}
[
  ['NOTICE_CREATED', 'NOTICE', 'Created draft notice "Maintenance charges for Q4"', 120],
  ['COMPLAINT_STATUS_CHANGED', 'COMPLAINT', 'CMP-1001 → In progress', 1260],
  ['NOTICE_PUBLISHED', 'NOTICE', 'Published "Water supply interruption on Saturday"', 1440],
  ['RESIDENT_REQUESTED', 'RESIDENT', 'Ishaan Verma requested tenancy of B-402', 13000],
  ['GUARD_ASSIGNED', 'GUARD', 'Suresh Patil assigned to Service Gate (Night shift)', 20000],
  ['STAFF_CREATED', 'DOMESTIC_STAFF', 'Registered Lakshmi Iyer (Cook)', 40000],
].forEach(([a, e, s, m]) => log(a as string, e as string, null, s as string, 'Anita Desai', minutesAgo(m as number)));
audit.sort(byNewest((a) => a.occurredAt));

// ---------- derived
function refreshOccupants() {
  for (const f of flats) {
    f.occupants = residents.filter((r) => r.flat.id === f.id && (r.status === 'ACTIVE' || r.status === 'PENDING'))
      .map((r) => ({ membershipId: r.id, userId: r.userId, name: r.name, occupancy: r.occupancy, status: r.status, primary: r.primary }));
  }
}

function dashboard() {
  const t = today();
  const isToday = (s: string | null) => !!s && localDate(new Date(s)) === t;
  const active = residents.filter((r) => r.status === 'ACTIVE');
  return {
    societyId: SOCIETY_ID, date: t,
    visitorsToday: visitors.filter((v) => isToday(v.requestedAt)).length,
    pendingVisitorApprovals: visitors.filter((v) => v.status === 'PENDING').length,
    visitorsInside: visitors.filter((v) => v.status === 'CHECKED_IN').length,
    deliveriesToday: deliveries.filter((d) => isToday(d.requestedAt)).length,
    pendingDeliveryApprovals: deliveries.filter((d) => d.status === 'PENDING').length,
    openComplaints: complaints.filter((c) => c.status === 'OPEN').length,
    inProgressComplaints: complaints.filter((c) => c.status === 'IN_PROGRESS').length,
    pendingResidentRequests: residents.filter((r) => r.status === 'PENDING').length,
    activeResidents: active.length,
    activeGuards: guards.filter((g) => g.status === 'ACTIVE').length,
    guardsOnDuty: guards.filter((g) => g.onDuty && g.status === 'ACTIVE').length,
    staffInside: staff.filter((s) => s.inside).length,
    totalFlats: flats.length,
    occupiedFlats: new Set(active.map((r) => r.flat.id)).size,
    generatedAt: iso(now()),
  };
}

function range(q: Q) {
  const to = String(q.to || today());
  const fromDefault = new Date(to + 'T00:00:00');
  fromDefault.setDate(fromDefault.getDate() - 6);
  const from = String(q.from || localDate(fromDefault));
  const days: string[] = [];
  for (let d = new Date(from + 'T00:00:00'); localDate(d) <= to; d.setDate(d.getDate() + 1)) days.push(localDate(d));
  return { from, to, days };
}
const countBy = <T,>(xs: T[], key: (x: T) => string) =>
  xs.reduce<Record<string, number>>((acc, x) => ((acc[key(x)] = (acc[key(x)] ?? 0) + 1), acc), {});
function daily<T>(days: string[], xs: T[], at: (x: T) => string, key: (x: T) => string) {
  return days.map((date) => {
    const items = xs.filter((x) => localDate(new Date(at(x))) === date);
    return { date, total: items.length, breakdown: countBy(items, key) };
  });
}

// ---------- router
type Handler = (m: RegExpMatchArray, q: Q, body: any) => unknown;
const routes: [string, RegExp, Handler][] = [];
const on = (method: string, pattern: string, h: Handler) =>
  routes.push([method, new RegExp('^' + pattern.replace(/\{id\}/g, '([^/]+)') + '$'), h]);
const find = <T extends { id: string }>(xs: T[], id: string, what: string) => {
  const x = xs.find((i) => i.id === id);
  if (!x) throw new MockError(404, 'NOT_FOUND', `${what} not found.`);
  return x;
};
const required = (body: any, fields: Record<string, string>) => {
  const errors = Object.entries(fields).filter(([f]) => body?.[f] === undefined || body?.[f] === null || String(body[f]).trim() === '')
    .map(([field, message]) => ({ field, message }));
  if (errors.length) throw new MockError(400, 'VALIDATION_FAILED', 'Please check the highlighted fields.', errors);
};
const validMobile = (body: any) => {
  if (body?.mobile && !/^[6-9]\d{9}$/.test(String(body.mobile)))
    throw new MockError(400, 'VALIDATION_FAILED', 'Please check the highlighted fields.', [{ field: 'mobile', message: 'Enter a valid 10-digit mobile number' }]);
};

let sessionUser: CurrentUser | null = null;
const pendingOtp: Record<string, string> = {};

on('POST', '/auth/request-otp', (_m, _q, body) => {
  required(body, { mobile: 'Mobile number is required' });
  const mobile = String(body.mobile);
  if (otherUsers[mobile] === 'inactive') throw new MockError(403, 'USER_INACTIVE', 'This account has been deactivated.');
  if (!admins[mobile] && !otherUsers[mobile]) throw new MockError(404, 'USER_NOT_FOUND', 'This mobile number is not registered.');
  const requestId = uuid();
  pendingOtp[requestId] = mobile;
  return { requestId, resendAfterSeconds: 30, expiresInSeconds: 300 };
});
on('POST', '/auth/verify-otp', (_m, _q, body) => {
  if (pendingOtp[body?.requestId] !== body?.mobile) throw new MockError(400, 'OTP_EXPIRED', 'This code has expired. Request a new one.');
  if (body.otp !== '123456') throw new MockError(400, 'OTP_INVALID', 'Incorrect code. Please try again.');
  const user: CurrentUser = admins[body.mobile] ?? {
    id: uuid(), name: otherUsers[body.mobile] === 'guard' ? 'Guard user' : 'Resident user', mobile: body.mobile, countryCode: '+91', email: null,
    role: otherUsers[body.mobile] === 'guard' ? 'GUARD' : 'RESIDENT', roles: [otherUsers[body.mobile] === 'guard' ? 'GUARD' : 'RESIDENT'],
    status: 'ACTIVE', activeSocietyId: SOCIETY_ID, memberships: [],
  };
  sessionUser = user;
  return { accessToken: `mock.${body.mobile}`, refreshToken: `mock-refresh.${body.mobile}`, tokenType: 'Bearer', expiresIn: 900, refreshExpiresIn: 2592000, user };
});
on('POST', '/auth/refresh', (_m, _q, body) => {
  const mobile = String(body?.refreshToken ?? '').split('.')[1];
  if (!admins[mobile]) throw new MockError(401, 'INVALID_REFRESH_TOKEN', 'Please sign in again.');
  return { accessToken: `mock.${mobile}`, refreshToken: `mock-refresh.${mobile}`, tokenType: 'Bearer', expiresIn: 900, refreshExpiresIn: 2592000, user: admins[mobile] };
});
on('POST', '/auth/logout', () => { sessionUser = null; return undefined; });
on('GET', '/users/me', () => sessionUser);

on('GET', '/admin/dashboard', () => dashboard());

on('GET', '/reports/visitors', (_m, q) => {
  const { from, to, days } = range(q);
  const xs = visitors.filter((v) => days.includes(localDate(new Date(v.requestedAt))));
  return { from, to, total: xs.length, entered: xs.filter((v) => v.entryAt).length, rejected: xs.filter((v) => v.status === 'REJECTED').length,
    invited: xs.filter((v) => v.source === 'INVITATION').length, byStatus: countBy(xs, (v) => v.status), byType: countBy(xs, (v) => v.type),
    daily: daily(days, xs, (v) => v.requestedAt, (v) => v.type) };
});
on('GET', '/reports/deliveries', (_m, q) => {
  const { from, to, days } = range(q);
  const xs = deliveries.filter((d) => days.includes(localDate(new Date(d.requestedAt))));
  return { from, to, total: xs.length, entered: xs.filter((d) => d.entryAt).length, rejected: xs.filter((d) => d.status === 'REJECTED').length,
    leftAtGate: xs.filter((d) => d.status === 'LEFT_AT_GATE').length, byCategory: countBy(xs, (d) => d.category), byStatus: countBy(xs, (d) => d.status),
    daily: daily(days, xs, (d) => d.requestedAt, (d) => d.category) };
});
on('GET', '/reports/complaints', (_m, q) => {
  const { from, to, days } = range(q);
  const xs = complaints.filter((c) => days.includes(localDate(new Date(c.createdAt))));
  const resolved = complaints.filter((c) => c.resolvedAt && days.includes(localDate(new Date(c.resolvedAt))));
  const hours = resolved.map((c) => (Date.parse(c.resolvedAt!) - Date.parse(c.createdAt)) / 36e5);
  return { from, to, raised: xs.length, resolved: resolved.length,
    averageResolutionHours: hours.length ? hours.reduce((a, b) => a + b, 0) / hours.length : null,
    currentlyOpen: complaints.filter((c) => c.status === 'OPEN' || c.status === 'IN_PROGRESS').length,
    byStatus: countBy(xs, (c) => c.status), byCategory: countBy(xs, (c) => c.category), daily: daily(days, xs, (c) => c.createdAt, (c) => c.category) };
});

// structure
on('GET', '/towers', () => towers);
on('POST', '/towers', (_m, _q, body) => {
  required(body, { code: 'Tower code is required', name: 'Tower name is required' });
  if (towers.some((t) => t.code.toLowerCase() === String(body.code).toLowerCase())) throw new MockError(409, 'DUPLICATE', `Tower ${body.code} already exists.`);
  const t: Tower = { id: uuid(), societyId: SOCIETY_ID, code: String(body.code).toUpperCase(), name: body.name, floorCount: body.floorCount ?? null, status: 'ACTIVE', wings: [], createdAt: iso(now()) };
  towers.push(t);
  log('TOWER_CREATED', 'TOWER', t.id, `Created ${t.name}`);
  return t;
});
on('GET', '/flats', (_m, q) => {
  refreshOccupants();
  const xs = flats.filter((f) => (!q.towerId || f.towerId === q.towerId) && (!q.status || f.status === q.status) && matches(q, f.label, f.flatNumber, ...f.occupants.map((o) => o.name)));
  return paginate(xs, q);
});
on('GET', '/society/flats', () => parkingMock.flatsFor(activeSociety) ?? flats.filter((f) => f.status === 'ACTIVE').map(refOf));
on('PATCH', '/flats/{id}/status', (m, _q, body) => {
  const f = find(flats, m[1], 'Flat');
  f.status = body.status;
  log('FLAT_STATUS_CHANGED', 'FLAT', f.id, `${f.label} → ${body.status}`);
  return f;
});
on('POST', '/flats/bulk', (_m, _q, body) => {
  const t = find(towers, body.towerId, 'Tower');
  let created = 0;
  const skippedNumbers: string[] = [];
  for (let floor = Number(body.fromFloor); floor <= Number(body.toFloor); floor++) {
    for (let unit = 1; unit <= Number(body.unitsPerFloor); unit++) {
      const flatNumber = floor === 0 ? `G${String(unit).padStart(2, '0')}` : floor < 0 ? `B${-floor}${String(unit).padStart(2, '0')}` : `${floor}${String(unit).padStart(2, '0')}`;
      if (flats.some((f) => f.towerId === t.id && f.flatNumber === flatNumber)) { skippedNumbers.push(flatNumber); continue; }
      flats.push({ id: uuid(), societyId: SOCIETY_ID, towerId: t.id, towerCode: t.code, towerName: t.name, wingId: null, wingName: null,
        floorNumber: floor, flatNumber, label: `${t.code}-${flatNumber}`, flatType: body.flatType || null, areaSqft: null, status: 'ACTIVE', occupants: [], createdAt: iso(now()) });
      created++;
    }
  }
  t.floorCount = Math.max(t.floorCount ?? 0, Number(body.toFloor));
  log('FLATS_BULK_CREATED', 'TOWER', t.id, `Created ${created} flats in ${t.name}`);
  return { created, skipped: skippedNumbers.length, skippedNumbers };
});

// residents
on('GET', '/residents', (_m, q) => paginate(
  residents.filter((r) => (!q.status || r.status === q.status) && (!q.towerId || r.flat.tower === towers.find((t) => t.id === q.towerId)?.code) && matches(q, r.name, r.mobile, r.flat.label))
    .sort(byNewest((r) => r.createdAt)), q));
on('POST', '/residents', (_m, _q, body) => {
  required(body, { name: 'Name is required', mobile: 'Mobile number is required', flatId: 'flatId is required', occupancy: 'occupancy is required' });
  validMobile(body);
  const f = find(flats, body.flatId, 'Flat');
  const r: Resident = { ...mkResident(body.name, body.mobile, f.label, body.occupancy, 'ACTIVE', body.startDate || today()), email: body.email || null };
  residents.push(r);
  log('RESIDENT_CREATED', 'RESIDENT', r.id, `Registered ${r.name} for ${f.label}`);
  return r;
});
on('POST', '/residents/{id}/approve', (m) => {
  const r = find(residents, m[1], 'Resident');
  if (r.status !== 'PENDING') throw new MockError(409, 'INVALID_STATUS_TRANSITION', 'Only pending requests can be approved.');
  Object.assign(r, { status: 'ACTIVE', approvedAt: iso(now()) });
  log('RESIDENT_APPROVED', 'RESIDENT', r.id, `Approved ${r.name} for ${r.flat.label}`);
  return r;
});
on('POST', '/residents/{id}/reject', (m, _q, body) => {
  const r = find(residents, m[1], 'Resident');
  Object.assign(r, { status: 'REJECTED', endReason: body?.reason || null });
  log('RESIDENT_REJECTED', 'RESIDENT', r.id, `Rejected ${r.name} for ${r.flat.label}`);
  return r;
});
on('POST', '/residents/{id}/end', (m, _q, body) => {
  const r = find(residents, m[1], 'Resident');
  Object.assign(r, { status: 'ENDED', endDate: body?.endDate || today(), endReason: body?.reason || 'Moved out' });
  log('RESIDENT_ENDED', 'RESIDENT', r.id, `${r.name} moved out of ${r.flat.label}`);
  return r;
});

// guards & gates
on('GET', '/guards', (_m, q) => paginate(guards.filter((g) => (!q.status || g.status === q.status) && matches(q, g.name, g.mobile, g.employeeCode)), q));
on('POST', '/guards', (_m, _q, body) => {
  required(body, { name: 'Name is required', mobile: 'Mobile number is required' });
  validMobile(body);
  const gate = body.gateId ? find(gates, body.gateId, 'Gate') : null;
  const g: Guard = { id: uuid(), societyId: SOCIETY_ID, userId: uuid(), name: body.name, mobile: body.mobile, employeeCode: body.employeeCode || null,
    agencyName: body.agencyName || null, status: 'ACTIVE', onDuty: false, dutyChangedAt: null,
    permissions: body.permissions?.length ? body.permissions : ['VISITOR_ENTRY', 'DELIVERY_ENTRY', 'STAFF_ATTENDANCE', 'VEHICLE_ENTRY'],
    assignment: gate ? assignment(gate, body.shiftName || 'Shift', body.shiftStart || '08:00', body.shiftEnd || '20:00') : null, createdAt: iso(now()) };
  guards.push(g);
  log('GUARD_CREATED', 'GUARD', g.id, `Registered guard ${g.name}`);
  return g;
});
on('PUT', '/guards/{id}', (m, _q, body) => {
  const g = find(guards, m[1], 'Guard');
  Object.assign(g, Object.fromEntries(Object.entries(body ?? {}).filter(([, v]) => v !== undefined)));
  log('GUARD_UPDATED', 'GUARD', g.id, `Updated guard ${g.name}`);
  return g;
});
on('PATCH', '/guards/{id}/status', (m, _q, body) => {
  const g = find(guards, m[1], 'Guard');
  g.status = body.status;
  if (g.status === 'INACTIVE') g.onDuty = false;
  log('GUARD_STATUS_CHANGED', 'GUARD', g.id, `${g.name} → ${body.status}`);
  return g;
});
on('POST', '/guards/{id}/assignments', (m, _q, body) => {
  const g = find(guards, m[1], 'Guard');
  const gate = find(gates, body.gateId, 'Gate');
  g.assignment = assignment(gate, body.shiftName || 'Shift', body.shiftStart || '08:00', body.shiftEnd || '20:00');
  log('GUARD_ASSIGNED', 'GUARD', g.id, `${g.name} assigned to ${gate.name}`);
  return g.assignment;
});
on('GET', '/guards/{id}/activity', (m, q) => {
  const g = find(guards, m[1], 'Guard');
  const items = visitors.filter((v) => v.createdBy === g.name || v.history.some((h) => h.actor === g.name)).slice(0, 50)
    .map((v) => ({ at: v.entryAt ?? v.requestedAt, kind: 'VISITOR', title: `${v.name} → ${v.flat.label}`, referenceId: v.id, status: v.status }));
  return paginate(items, q);
});
on('GET', '/gates', () => gates);
on('POST', '/gates', (_m, _q, body) => {
  required(body, { name: 'Gate name is required' });
  const g: Gate = { id: uuid(), societyId: SOCIETY_ID, name: body.name, gateType: body.gateType || 'OTHER', status: 'ACTIVE', createdAt: iso(now()) };
  gates.push(g);
  log('GATE_CREATED', 'GATE', g.id, `Created ${g.name}`);
  return g;
});
on('PATCH', '/gates/{id}/status', (m, _q, body) => {
  const g = find(gates, m[1], 'Gate');
  g.status = body.status;
  log('GATE_STATUS_CHANGED', 'GATE', g.id, `${g.name} → ${body.status}`);
  return g;
});

// gate traffic
const visitorScope: Record<string, VisitorStatus[]> = {
  PENDING: ['PENDING'], EXPECTED: ['APPROVED', 'PRE_APPROVED'], INSIDE: ['CHECKED_IN'],
  HISTORY: ['CHECKED_OUT', 'REJECTED', 'CANCELLED', 'EXPIRED'],
};
on('GET', '/visitors', (_m, q) => paginate(visitors.filter((v) => (!q.scope || visitorScope[String(q.scope)].includes(v.status)) && (!q.status || v.status === q.status)
  && matches(q, v.name, v.mobile, v.flat.label, v.vehicleNumber)), q));
on('GET', '/visitors/{id}', (m) => find(visitors, m[1], 'Visitor'));
const deliveryScope: Record<string, DeliveryStatus[]> = {
  PENDING: ['PENDING'], ACTIVE: ['APPROVED', 'ENTERED'], HISTORY: ['COMPLETED', 'REJECTED', 'LEFT_AT_GATE', 'CANCELLED'],
};
on('GET', '/deliveries', (_m, q) => paginate(deliveries.filter((d) => (!q.scope || deliveryScope[String(q.scope)].includes(d.status))
  && matches(q, d.company, d.agentName, d.flat.label)), q));

// staff
on('GET', '/domestic-staff', (_m, q) => paginate(staff.filter((s) => (!q.category || s.category === q.category)
  && (!q.presence || (q.presence === 'INSIDE') === s.inside) && matches(q, s.name, s.mobile, s.passNumber)), q));
on('POST', '/domestic-staff', (_m, _q, body) => {
  required(body, { name: 'Name is required', mobile: 'Mobile number is required', category: 'Category is required' });
  validMobile(body);
  const s: Staff = { id: uuid(), name: body.name, mobile: body.mobile, category: body.category, photoUrl: null,
    assignedFlats: (body.flatIds ?? []).map((id: string) => refOf(find(flats, id, 'Flat'))), inside: false, lastCheckInAt: null, lastCheckOutAt: null,
    workingSince: body.workingSince || today(), passNumber: body.passNumber || `GR-S-${1026 + staff.length}`, status: 'ACTIVE' };
  staff.push(s);
  log('STAFF_CREATED', 'DOMESTIC_STAFF', s.id, `Registered ${s.name} (${s.category})`);
  return s;
});
on('PATCH', '/domestic-staff/{id}/status', (m, _q, body) => {
  const s = find(staff, m[1], 'Staff member');
  s.status = body.status;
  log('STAFF_STATUS_CHANGED', 'DOMESTIC_STAFF', s.id, `${s.name} → ${body.status}`);
  return s;
});
on('GET', '/domestic-staff/{id}/attendance', (m, q) => {
  const s = find(staff, m[1], 'Staff member');
  const items = Array.from({ length: 10 }, (_, i) => {
    const inAt = new Date(Date.now() - (i + (s.inside ? 0 : 1)) * 864e5);
    inAt.setHours(8, 30 + (i % 3) * 7, 0, 0);
    const outAt = new Date(inAt.getTime() + 5.5 * 36e5);
    return { id: uuid(), staffId: s.id, staffName: s.name, category: s.category, checkInAt: iso(inAt),
      checkOutAt: i === 0 && s.inside ? null : iso(outAt), gate: { id: gates[0].id, name: gates[0].name }, recordedBy: 'Ramesh Yadav', checkOutRecordedBy: 'Ramesh Yadav' };
  });
  return paginate(s.lastCheckInAt ? items : [], q);
});

// complaints
const complaintLabels: Record<ComplaintStatus, string> = { OPEN: 'Open', IN_PROGRESS: 'In progress', RESOLVED: 'Resolved', CLOSED: 'Closed' };
on('GET', '/complaints', (_m, q) => paginate(complaints.filter((c) => (!q.status || c.status === q.status) && (!q.category || c.category === q.category)
  && matches(q, c.title, c.ticketNumber, c.flat.label, c.raisedBy.name)), q));
on('GET', '/complaints/{id}', (m) => find(complaints, m[1], 'Complaint'));
on('PATCH', '/complaints/{id}/status', (m, _q, body) => {
  const c = find(complaints, m[1], 'Complaint');
  if (c.status === 'CLOSED') throw new MockError(409, 'INVALID_STATUS_TRANSITION', 'A closed complaint cannot be changed.');
  const at = iso(now());
  c.status = body.status;
  c.updatedAt = at;
  if (body.remarks) c.adminRemarks = body.remarks;
  if (body.status === 'RESOLVED') c.resolvedAt = at;
  if (body.status === 'CLOSED') c.closedAt = at;
  c.history.push(ev(complaintLabels[c.status], at, 'Society Office', c.status, body.remarks || null));
  log('COMPLAINT_STATUS_CHANGED', 'COMPLAINT', c.id, `${c.ticketNumber} → ${complaintLabels[c.status]}`);
  return c;
});
on('POST', '/complaints/{id}/comments', (m, _q, body) => {
  required(body, { body: 'Comment is required' });
  const c = find(complaints, m[1], 'Complaint');
  c.comments.push({ id: uuid(), authorName: sessionUser?.name ?? 'Society Office', body: body.body, internal: !!body.internal, createdAt: iso(now()) });
  return c;
});

// notices
const audienceLabel = (a: string) => ({ ALL: 'Everyone', RESIDENTS: 'All residents', GUARDS: 'Security guards', TOWERS: 'Selected towers' } as Record<string, string>)[a] ?? a;
on('GET', '/notices', (_m, q) => paginate(notices.filter((n) => (q.includeDrafts === 'true' || q.includeDrafts === true || n.status === 'PUBLISHED')
  && (!q.category || n.category === q.category)).sort(byNewest((n) => n.publishedAt ?? n.createdAt)), q));
on('POST', '/notices', (_m, _q, body: NoticeRequest) => {
  required(body, { title: 'Title is required', body: 'Message is required', category: 'Category is required' });
  const at = iso(now());
  const audienceType = body.audience ?? 'RESIDENTS';
  const n: Notice = { id: uuid(), title: body.title, body: body.body, category: body.category, publishedAt: body.publish ? at : null,
    postedBy: body.postedBy || 'Society Office', important: !!body.important, read: false, audience: audienceLabel(audienceType), audienceType,
    towerIds: body.towerIds ?? [], status: body.publish ? 'PUBLISHED' : 'DRAFT', attachments: [], createdAt: at, updatedAt: at };
  notices.unshift(n);
  log(body.publish ? 'NOTICE_PUBLISHED' : 'NOTICE_CREATED', 'NOTICE', n.id, `${body.publish ? 'Published' : 'Created draft'} "${n.title}"`);
  return n;
});
on('PUT', '/notices/{id}', (m, _q, body: NoticeRequest) => {
  const n = find(notices, m[1], 'Notice');
  required(body, { title: 'Title is required', body: 'Message is required', category: 'Category is required' });
  const audienceType = body.audience ?? n.audienceType;
  Object.assign(n, { title: body.title, body: body.body, category: body.category, important: !!body.important, postedBy: body.postedBy || n.postedBy,
    audienceType, audience: audienceLabel(audienceType), towerIds: body.towerIds ?? [], updatedAt: iso(now()) });
  log('NOTICE_UPDATED', 'NOTICE', n.id, `Edited "${n.title}"`);
  return n;
});
on('POST', '/notices/{id}/publish', (m) => {
  const n = find(notices, m[1], 'Notice');
  Object.assign(n, { status: 'PUBLISHED', publishedAt: iso(now()) });
  log('NOTICE_PUBLISHED', 'NOTICE', n.id, `Published "${n.title}"`);
  return n;
});
on('DELETE', '/notices/{id}', (m) => {
  const n = find(notices, m[1], 'Notice');
  notices.splice(notices.indexOf(n), 1);
  log('NOTICE_DELETED', 'NOTICE', n.id, `Deleted "${n.title}"`);
  return undefined;
});

// audit
on('GET', '/audit-logs', (_m, q) => paginate(audit.filter((a) => a.societyId === (activeSociety ?? SOCIETY_ID) && (!q.entityType || a.entityType === q.entityType)
  && (!q.from || localDate(new Date(a.occurredAt)) >= String(q.from)) && (!q.to || localDate(new Date(a.occurredAt)) <= String(q.to))
  && matches(q, a.summary, a.actorName, a.action)), q));

// vehicles & parking (society-aware, see parkingData.ts)
let activeSociety: string | null = SOCIETY_ID;
const parkingMock = registerParkingMocks({
  on,
  fail: (status, code, message, errors = []) => { throw new MockError(status, code, message, errors); },
  paginate,
  uuid,
  rand,
  societyId: () => activeSociety,
  memberOf: () => (sessionUser?.roles.includes('SUPER_ADMIN') ? [SOCIETY_ID, LAKEVIEW.id, PALM_GROVE.id] : sessionUser?.memberships.map((m) => m.societyId) ?? []),
  actor: () => sessionUser?.name ?? 'Society Office',
  log: (action, entityType, entityId, summary) => log(action, entityType, entityId, summary, sessionUser?.name ?? 'Society Office', iso(now()), activeSociety ?? SOCIETY_ID),
  greenwood: {
    society: { id: SOCIETY_ID, name: SOCIETY_NAME, city: 'Pune' },
    flats: () => flats.filter((f) => f.status === 'ACTIVE').map(refOf),
    gates: gates.map((g) => ({ id: g.id, name: g.name })),
    residents: residents.map((r) => ({ name: r.name, flat: r.flat })),
    visitors: visitors.map((v) => ({ id: v.id, name: v.name, mobile: v.mobile, flat: v.flat, vehicleNumber: v.vehicleNumber, purpose: v.purpose })),
  },
});

// emergency alerts (SOS, see sosData.ts)
registerSosMocks({
  on,
  fail: (status, code, message, errors = []) => { throw new MockError(status, code, message, errors); },
  paginate,
  uuid,
  actor: () => ({ name: sessionUser?.name ?? 'Society Office', mobile: sessionUser?.mobile ?? '' }),
  log: (action, entityType, entityId, summary) => log(action, entityType, entityId, summary, sessionUser?.name ?? 'Society Office'),
  residents: residents.filter((r) => r.status === 'ACTIVE')
    .map((r) => ({ name: r.name, mobile: r.mobile, flat: r.flat, family: r.familyMembers.map((f) => f.name) })),
});

// polls & events (see communityData.ts)
registerCommunityMocks({
  on,
  fail: (status, code, message, errors = []) => { throw new MockError(status, code, message, errors); },
  paginate,
  uuid,
  log: (action, entityType, entityId, summary) => log(action, entityType, entityId, summary, sessionUser?.name ?? 'Society Office'),
  residents: residents.filter((r) => r.status === 'ACTIVE').map((r) => r.name),
});

// gate passes & kid exit passes (see passesData.ts)
const passChildren = ['Kabir Mehta', 'Ira Sharma', 'Vivaan Gupta', 'Anaya Rao'];
registerPassesMocks({
  on,
  fail: (status, code, message) => { throw new MockError(status, code, message); },
  paginate,
  uuid,
  rand,
  residents: residents.filter((r) => r.status === 'ACTIVE')
    .map((r, i) => ({ name: r.name, mobile: r.mobile, flat: r.flat, child: passChildren[i % passChildren.length] })),
  gates: gates.map((g) => ({ id: g.id, name: g.name })),
});

// amenities & bookings (see amenitiesData.ts)
registerAmenitiesMocks({
  on,
  fail: (status, code, message, errors = []) => { throw new MockError(status, code, message, errors); },
  paginate,
  uuid,
  actor: () => sessionUser?.name ?? 'Society Office',
  log: (action, entityType, entityId, summary) => log(action, entityType, entityId, summary, sessionUser?.name ?? 'Society Office'),
  residents: residents.filter((r) => r.status === 'ACTIVE').map((r) => ({ name: r.name, mobile: r.mobile, flat: r.flat })),
});

// maintenance billing (see billingData.ts)
registerBillingMocks({
  on,
  fail: (status, code, message, errors = []) => { throw new MockError(status, code, message, errors); },
  paginate,
  uuid,
  actor: () => sessionUser?.name ?? 'Society Office',
  log: (action, entityType, entityId, summary) => log(action, entityType, entityId, summary, sessionUser?.name ?? 'Society Office'),
  flats: () => flats.filter((f) => f.status === 'ACTIVE').map((f) => ({ flat: refOf(f), areaSqft: f.areaSqft })),
});

// ---------- entry point
export async function handleMock<T>(method: string, path: string, query: Q, body: unknown, headers: Record<string, string>): Promise<T> {
  await new Promise((r) => setTimeout(r, 120 + Math.random() * 180));
  activeSociety = headers['X-Society-Id'] ?? null;
  const isPublic = path.startsWith('/auth/') && path !== '/auth/me';
  const token = headers.Authorization?.replace('Bearer ', '');
  if (!isPublic) {
    const mobile = token?.split('.')[1];
    if (!mobile || !(admins[mobile] || otherUsers[mobile])) throw toApiError(new MockError(401, 'UNAUTHORIZED', 'Please sign in.'));
    if (!sessionUser) sessionUser = admins[mobile] ?? null;
  }
  for (const [m, re, h] of routes) {
    if (m !== method) continue;
    const match = path.match(re);
    if (!match) continue;
    try {
      return structuredClone(h(match, query, body)) as T;
    } catch (e) {
      throw toApiError(e);
    }
  }
  throw toApiError(new MockError(404, 'NOT_FOUND', `Demo mode doesn't support ${method} ${path} yet.`));
}

function toApiError(e: unknown) {
  if (e instanceof MockError) return new ApiError(e.status, { code: e.code, message: e.message, errors: e.errors });
  return e;
}
