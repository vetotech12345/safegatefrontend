// Types mirror the backend DTOs (mygateappbackend/src/main/java/com/mygateapp/**/dto).

export type UUID = string;
export type ActiveStatus = 'ACTIVE' | 'INACTIVE';

export interface Page<T> {
  content: T[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
  numberOfElements: number;
  empty: boolean;
}

export interface FlatRef { id: UUID; tower: string; wing: string | null; number: string; label: string }
export interface GateRef { id: UUID; name: string }
export interface UserRef { id: UUID; name: string }
export interface TimelineEvent { title: string; at: string; actor: string | null; status: string | null; description: string | null }

// ---- Auth / user
export type Role = 'SUPER_ADMIN' | 'SOCIETY_ADMIN' | 'RESIDENT' | 'GUARD';
export interface Membership { societyId: UUID; societyName: string; role: Role; status: string }
export interface CurrentUser {
  id: UUID;
  name: string | null;
  mobile: string;
  countryCode: string;
  email: string | null;
  role: Role;
  roles: Role[];
  status: string;
  activeSocietyId: UUID | null;
  memberships: Membership[];
}
export interface OtpRequestResponse { requestId: string; resendAfterSeconds: number; expiresInSeconds: number }
export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  refreshExpiresIn: number;
  user: CurrentUser;
}

// ---- Dashboard & reports
export interface AdminDashboard {
  societyId: UUID;
  date: string;
  visitorsToday: number;
  pendingVisitorApprovals: number;
  visitorsInside: number;
  deliveriesToday: number;
  pendingDeliveryApprovals: number;
  openComplaints: number;
  inProgressComplaints: number;
  pendingResidentRequests: number;
  activeResidents: number;
  activeGuards: number;
  guardsOnDuty: number;
  staffInside: number;
  totalFlats: number;
  occupiedFlats: number;
  generatedAt: string;
}
export interface DailyCount { date: string; total: number; breakdown: Record<string, number> }
export interface VisitorReport {
  from: string; to: string; total: number; entered: number; rejected: number; invited: number;
  byStatus: Record<string, number>; byType: Record<string, number>; daily: DailyCount[];
}
export interface DeliveryReport {
  from: string; to: string; total: number; entered: number; rejected: number; leftAtGate: number;
  byCategory: Record<string, number>; byStatus: Record<string, number>; daily: DailyCount[];
}
export interface ComplaintReport {
  from: string; to: string; raised: number; resolved: number; averageResolutionHours: number | null;
  currentlyOpen: number; byStatus: Record<string, number>; byCategory: Record<string, number>; daily: DailyCount[];
}

// ---- Structure
export interface Wing { id: UUID; towerId: UUID; name: string }
export interface Tower {
  id: UUID; societyId: UUID; code: string; name: string; floorCount: number | null;
  status: ActiveStatus; wings: Wing[]; createdAt: string;
}
export interface Occupant { membershipId: UUID; userId: UUID; name: string; occupancy: string; status: string; primary: boolean }
export interface Flat {
  id: UUID; societyId: UUID; towerId: UUID; towerCode: string; towerName: string; wingId: UUID | null;
  wingName: string | null; floorNumber: number; flatNumber: string; label: string; flatType: string | null;
  areaSqft: number | null; status: ActiveStatus; occupants: Occupant[]; createdAt: string;
}
export interface BulkCreateFlatsResponse { created: number; skipped: number; skippedNumbers: string[] }

// ---- Residents
export type Occupancy = 'OWNER' | 'TENANT';
export type ResidentStatus = 'PENDING' | 'ACTIVE' | 'REJECTED' | 'ENDED';
export interface Resident {
  id: UUID; userId: UUID; name: string; mobile: string; email: string | null; flat: FlatRef;
  occupancy: Occupancy; status: ResidentStatus; primary: boolean; startDate: string | null; endDate: string | null;
  endReason: string | null; approvedAt: string | null; createdAt: string;
  familyMembers: { id: UUID; flatId: UUID; name: string; relation: string; mobile: string | null }[];
}

// ---- Guards & gates
export type GuardPermission = 'VISITOR_ENTRY' | 'DELIVERY_ENTRY' | 'STAFF_ATTENDANCE';
export type GateType = 'MAIN' | 'SERVICE' | 'PEDESTRIAN' | 'VEHICLE' | 'OTHER';
export interface Assignment {
  id: UUID; gate: GateRef; shiftName: string | null; shiftStart: string | null; shiftEnd: string | null;
  shiftLabel: string | null; active: boolean; validFrom: string; validUntil: string | null;
}
export interface Guard {
  id: UUID; societyId: UUID; userId: UUID; name: string; mobile: string; employeeCode: string | null;
  agencyName: string | null; status: ActiveStatus; onDuty: boolean; dutyChangedAt: string | null;
  permissions: GuardPermission[]; assignment: Assignment | null; createdAt: string;
}
export interface Gate { id: UUID; societyId: UUID; name: string; gateType: GateType; status: ActiveStatus; createdAt: string }

// ---- Gate traffic
export type VisitorStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'PRE_APPROVED' | 'CHECKED_IN' | 'CHECKED_OUT' | 'CANCELLED' | 'EXPIRED';
export type VisitorType = 'GUEST' | 'FAMILY' | 'SERVICE' | 'DELIVERY' | 'CAB' | 'OTHER';
export interface Visitor {
  id: UUID; name: string; mobile: string; type: VisitorType; photoUrl: string | null; flat: FlatRef;
  gate: GateRef | null; purpose: string | null; status: VisitorStatus; source: 'WALK_IN' | 'INVITATION';
  requestedAt: string; decidedAt: string | null; decidedBy: string | null; rejectionReason: string | null;
  entryAt: string | null; exitAt: string | null; vehicleNumber: string | null; createdBy: string | null;
  passCode: string | null; validFrom: string | null; validUntil: string | null; guestCount: number;
  history: TimelineEvent[];
}
export type DeliveryCategory = 'FOOD' | 'GROCERY' | 'COURIER' | 'ECOMMERCE' | 'OTHER';
export type DeliveryStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'LEFT_AT_GATE' | 'ENTERED' | 'COMPLETED' | 'CANCELLED';
export interface Delivery {
  id: UUID; category: DeliveryCategory; company: string; agentName: string | null; agentMobile: string | null;
  flat: FlatRef; gate: GateRef | null; status: DeliveryStatus; requestedAt: string; requiresApproval: boolean;
  decidedAt: string | null; decidedBy: string | null; entryAt: string | null; exitAt: string | null;
  packageCount: number; notes: string | null; history: TimelineEvent[];
}

// ---- Domestic staff
export type StaffCategory = 'MAID' | 'DRIVER' | 'COOK' | 'CLEANER' | 'OTHER';
export interface Staff {
  id: UUID; name: string; mobile: string; category: StaffCategory; photoUrl: string | null; assignedFlats: FlatRef[];
  inside: boolean; lastCheckInAt: string | null; lastCheckOutAt: string | null; workingSince: string | null;
  passNumber: string | null; status: ActiveStatus;
}

// ---- Complaints
export type ComplaintCategory = 'PLUMBING' | 'ELECTRICAL' | 'LIFT' | 'SECURITY' | 'HOUSEKEEPING' | 'PARKING' | 'AMENITIES' | 'OTHER';
export type ComplaintStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
export interface ComplaintComment { id: UUID; authorName: string; body: string; internal: boolean; createdAt: string }
export interface Complaint {
  id: UUID; ticketNumber: string; category: ComplaintCategory; title: string; description: string;
  attachments: string[]; createdAt: string; updatedAt: string; status: ComplaintStatus; adminRemarks: string | null;
  flat: FlatRef; raisedBy: UserRef; assignedTo: UserRef | null; resolvedAt: string | null; closedAt: string | null;
  history: TimelineEvent[]; comments: ComplaintComment[];
}

// ---- Notices
export type NoticeCategory = 'GENERAL' | 'MAINTENANCE' | 'EVENT' | 'FINANCE' | 'SAFETY';
export type NoticeAudience = 'ALL' | 'RESIDENTS' | 'GUARDS' | 'TOWERS';
export interface Notice {
  id: UUID; title: string; body: string; category: NoticeCategory; publishedAt: string | null; postedBy: string;
  important: boolean; read: boolean; audience: string; audienceType: NoticeAudience; towerIds: UUID[];
  status: 'DRAFT' | 'PUBLISHED'; attachments: { id: UUID; name: string; url: string; size: string }[];
  createdAt: string; updatedAt: string;
}
export interface NoticeRequest {
  title: string; body: string; category: NoticeCategory; important?: boolean; audience?: NoticeAudience;
  towerIds?: UUID[]; postedBy?: string; publish?: boolean;
}

// ---- Audit
export interface AuditLog {
  id: UUID; societyId: UUID | null; actorUserId: UUID | null; actorName: string | null; action: string;
  entityType: string; entityId: UUID | null; summary: string; details: string | null; ipAddress: string | null;
  occurredAt: string;
}

// ---- Errors
export interface ApiErrorBody {
  success: false;
  code: string;
  message: string;
  errors: { field: string; message: string }[];
  timestamp?: string;
  path?: string;
}
