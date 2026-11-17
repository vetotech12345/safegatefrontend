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
export type GuardPermission = 'VISITOR_ENTRY' | 'DELIVERY_ENTRY' | 'STAFF_ATTENDANCE' | 'VEHICLE_ENTRY';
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

// ---- Vehicles & parking (backend V9: com.mygateapp.{vehicle,parking,parkingpayment,parkingreport}.dto)
// Money is a decimal string from the server ("120.00"): format it, never add or multiply it in the browser.
export type VehicleType = 'CAR' | 'BIKE' | 'SCOOTER' | 'OTHER';
export type VehicleCategory = 'RESIDENT' | 'VISITOR' | 'PAID' | 'SOCIETY' | 'STAFF' | 'SERVICE' | 'EMERGENCY';
export type RegistrationStatus = 'NOT_SUBMITTED' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
export type NumberFormat = 'INDIA' | 'GENERIC';
export type ParkingUsage = 'RESIDENT' | 'VISITOR' | 'PAID' | 'SOCIETY' | 'STAFF' | 'SERVICE' | 'EMERGENCY' | 'COMMON' | 'RESERVED';
export type SlotOperationalStatus = 'ACTIVE' | 'OUT_OF_SERVICE';
export type SlotStatus = 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'BLOCKED';
export type AllocationType = 'PERMANENT' | 'TEMPORARY' | 'VISITOR' | 'PAID' | 'SOCIETY';
export type AllocationStatus = 'ACTIVE' | 'PENDING' | 'SUSPENDED' | 'EXPIRED' | 'REVOKED';
export type PermitType = 'RESIDENT' | 'TEMPORARY' | 'VISITOR' | 'PAID_MONTHLY' | 'SOCIETY' | 'STAFF' | 'SERVICE' | 'EMERGENCY';
export type PermitStatus = 'ACTIVE' | 'PENDING_PAYMENT' | 'EXPIRED' | 'REVOKED' | 'SUSPENDED';
export type ParkingRequestType = 'ADDITIONAL_SLOT' | 'TEMPORARY_PERMIT' | 'VISITOR_SLOT' | 'PAID_PERMIT';
export type ParkingRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'CANCELLED';
/** Stored session status (report filter). */
export type SessionStoredStatus = 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
/** API session status: OVERSTAY = still inside past validUntil + grace. */
export type SessionStatus = 'ACTIVE' | 'OVERSTAY' | 'COMPLETED' | 'CANCELLED';
export type SessionScope = 'MINE' | 'ACTIVE' | 'OVERSTAY' | 'HISTORY';
export type ChargeStatus = 'NOT_APPLICABLE' | 'PENDING' | 'PAID' | 'WAIVED' | 'FAILED';
export type VehicleSearchField = 'VEHICLE' | 'FLAT' | 'SLOT' | 'PERMIT';
export type BillingUnit = 'HOURLY' | 'DAILY' | 'MONTHLY';
export type RateAppliesTo = 'VISITOR' | 'RESIDENT' | 'PUBLIC' | 'ALL';
/** PAID = confirmed. */
export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED' | 'WAIVED';
export type PaymentMethod = 'CASH' | 'UPI_AT_GATE' | 'CARD_AT_GATE' | 'UPI' | 'BANK_TRANSFER' | 'ONLINE' | 'WAIVER';
export type PaymentPurpose = 'SESSION' | 'PERMIT';
export type PaymentEventType = 'CREATED' | 'CONFIRMED' | 'FAILED' | 'REFUNDED' | 'WAIVED';

export interface Money { amount: string; currency: string }
export interface SocietyRef { id: UUID; name: string; city: string | null }
export interface AreaRef { id: UUID; name: string; level: string | null }
/** vehicleTypes = the vehicle types the slot accepts (two-wheelers share two-wheeler slots). */
export interface SlotRef { id: UUID; number: string; area: AreaRef; vehicleTypes: VehicleType[] }
export interface VehicleRef { id: UUID; registrationNumber: string; vehicleType: VehicleType; make: string | null; model: string | null; color: string | null }
export interface PermitRef { id: UUID; permitNumber: string; type: PermitType; status: PermitStatus; validUntil: string | null }

export interface VehicleRegistration { status: RegistrationStatus; submittedAt: string | null; reviewedAt: string | null; reviewedBy: string | null; remarks: string | null }
export interface Vehicle {
  id: UUID; registrationNumber: string; vehicleType: VehicleType; make: string | null; model: string | null; color: string | null;
  category: VehicleCategory; society: SocietyRef; flat: FlatRef | null; ownerName: string | null; active: boolean;
  registration: VehicleRegistration; assignedSlot: SlotRef | null; activePermit: PermitRef | null; createdAt: string; updatedAt: string;
}
export interface CreateVehicleRequest {
  registrationNumber: string; vehicleType: VehicleType; make?: string; model?: string; color?: string; flatId?: UUID;
  category?: VehicleCategory; ownerName?: string; numberFormat?: NumberFormat;
}
export interface UpdateVehicleRequest {
  registrationNumber?: string; vehicleType?: VehicleType; make?: string; model?: string; color?: string; active?: boolean;
  numberFormat?: NumberFormat; ownerName?: string;
}
export interface VehicleSearchResult {
  vehicleNumber: string; vehicleType: VehicleType; category: VehicleCategory; make: string | null; model: string | null; color: string | null;
  ownerLabel: string | null; flat: FlatRef | null; slot: SlotRef | null; permit: PermitRef | null; registrationStatus: RegistrationStatus | null;
  insideNow: boolean; activeSessionId: UUID | null; vehicleId: UUID | null;
}

export interface ParkingCapacity { totalSlots: number; residentSlots: number; visitorSlots: number; paidSlots: number; reservedSlots: number; outOfServiceSlots: number }
export interface ParkingSettings {
  societyId: UUID; visitorParkingEnabled: boolean; visitorParkingAutoApprove: boolean; maxVisitorParkingHours: number;
  paidParkingEnabled: boolean; externalPaidParkingAllowed: boolean; freeGraceMinutes: number; maxVehiclesPerFlat: number;
  maxTemporaryPermitDays: number; residentEntryRequiresPermit: boolean; paymentRequiredBeforeExit: boolean;
  emergencyOverrideAllowed: boolean; vehicleNumberFormat: NumberFormat; allowedVehicleTypes: VehicleType[];
  acceptedPaymentMethods: PaymentMethod[]; currency: string; rules: string[];
  /** Always false until an online payment provider is configured. */
  onlinePaymentEnabled: boolean; capacity: ParkingCapacity; updatedAt: string | null;
}
/** PUT /societies/{id}/parking/settings: full replacement. */
export type ParkingSettingsRequest = Omit<ParkingSettings, 'societyId' | 'onlinePaymentEnabled' | 'capacity' | 'updatedAt'>;
export interface ParkingConfig {
  visitorParkingEnabled: boolean; paidParkingEnabled: boolean; onlinePaymentEnabled: boolean; visitorParkingAutoApprove: boolean;
  maxVisitorParkingHours: number; maxVehiclesPerFlat: number; maxTemporaryPermitDays: number; vehicleNumberFormat: NumberFormat;
  allowedVehicleTypes: VehicleType[]; acceptedPaymentMethods: PaymentMethod[]; currency: string; rules: string[]; areas: ParkingArea[];
}

/** notes = description. Counts are live. */
export interface ParkingArea {
  id: UUID; code: string; name: string; level: string | null; usage: ParkingUsage; vehicleTypes: VehicleType[];
  totalSlots: number; availableSlots: number; occupiedSlots: number; outOfServiceSlots: number; reserved: boolean;
  notes: string | null; status: ActiveStatus; createdAt: string; updatedAt: string;
}
export interface AllocationSummary {
  id: UUID; allocationType: AllocationType; status: AllocationStatus; flat: FlatRef | null; vehicleNumber: string | null;
  validFrom: string; validUntil: string | null;
}
/** status combines the dimensions for display; allocated / occupied / reserved / operationalStatus are independent. */
export interface ParkingSlot {
  id: UUID; number: string; area: AreaRef; vehicleTypes: VehicleType[]; vehicleType: VehicleType; usage: ParkingUsage;
  status: SlotStatus; operationalStatus: SlotOperationalStatus; allocated: boolean; occupied: boolean; reserved: boolean;
  occupiedBy: string | null; currentAllocation: AllocationSummary | null; outOfServiceReason: string | null; notes: string | null;
  createdAt: string; updatedAt: string;
}
export interface AreaAvailability { area: AreaRef; available: number; total: number }
export interface ParkingAvailability {
  usage: ParkingUsage; vehicleType: VehicleType; from: string; until: string; availableSlots: number; totalSlots: number;
  areas: AreaAvailability[]; nextAvailableAt: string | null; paidAlternativeAvailable: boolean;
}

export interface ParkingAllocation {
  id: UUID; slot: SlotRef; allocationType: AllocationType; status: AllocationStatus; flat: FlatRef | null; vehicle: VehicleRef | null;
  validFrom: string; validUntil: string | null; permit: PermitRef | null; requestId: UUID | null; notes: string | null;
  endReason: string | null; createdAt: string;
}
export interface ParkingPermit {
  id: UUID; permitNumber: string; type: PermitType; status: PermitStatus; holderName: string | null; vehicleNumber: string | null;
  vehicleType: VehicleType | null; vehicleId: UUID | null; flat: FlatRef | null; slot: SlotRef | null; area: AreaRef | null;
  validFrom: string; validUntil: string | null; issuedBy: string | null; conditions: string[]; revokedAt: string | null; revokeReason: string | null;
}

export interface ParkingVisitorBlock { visitorId: UUID | null; name: string | null; mobile: string | null; purpose: string | null; expectedArrival: string | null; expectedDeparture: string | null }
export interface ParkingRequest {
  id: UUID; referenceNumber: string; type: ParkingRequestType; status: ParkingRequestStatus; flat: FlatRef; vehicle: VehicleRef | null;
  vehicleNumber: string | null; vehicleType: VehicleType | null; preferredArea: AreaRef | null; rate: ParkingRatePlan | null;
  validFrom: string | null; validUntil: string | null; reason: string | null; createdAt: string; decidedAt: string | null;
  decidedBy: string | null; decisionRemarks: string | null; assignedSlot: SlotRef | null; permit: PermitRef | null;
  visitor: ParkingVisitorBlock | null; quote: ParkingQuote | null; requestedBy: string | null; autoApproved: boolean;
}

export interface ParkingCharges {
  rate: ParkingRatePlan | null; estimated: Money | null; final: Money | null; paymentStatus: ChargeStatus; paymentId: UUID | null;
  paidUntil: string | null; paid: Money | null; outstanding: Money | null;
}
export interface ParkingSession {
  id: UUID; vehicleNumber: string; vehicleType: VehicleType; category: VehicleCategory; vehicle: VehicleRef | null;
  visitorId: UUID | null; visitorName: string | null; flat: FlatRef | null; slot: SlotRef | null; permit: PermitRef | null;
  entryGate: GateRef | null; entryAt: string; exitGate: GateRef | null; exitAt: string | null; validUntil: string | null;
  status: SessionStatus; charges: ParkingCharges | null; exitAllowed: boolean; exitBlockedReason: string | null; recordedBy: string | null;
  emergencyOverride: boolean; overrideReason: string | null; parkingRequestId: UUID | null; history: TimelineEvent[];
}
export interface GuardParkingDashboard {
  vehiclesInside: number; todayEntries: number; todayExits: number; visitorVehiclesWaiting: number; pendingRequests: number;
  activePaidSessions: number; overstayCount: number; areas: ParkingArea[]; recentSessions: ParkingSession[];
}

export interface ParkingRatePlan {
  id: UUID; code: string; name: string; description: string | null; billingUnit: BillingUnit; vehicleType: VehicleType | null;
  appliesTo: RateAppliesTo; amount: Money; freeMinutes: number; gracePeriodMinutes: number; maxPerDay: Money | null;
  overstayHourlyRate: Money | null; taxPercent: string | null; taxLabel: string | null; area: AreaRef | null;
  effectiveFrom: string | null; effectiveUntil: string | null; active: boolean;
}
export interface QuoteLine { label: string; amount: Money }
/** total = amount due now (subtotal + tax − alreadyPaid), computed by the server. */
export interface ParkingQuote {
  id: UUID; rate: ParkingRatePlan | null; sessionId: UUID | null; permitId: UUID | null; from: string | null; until: string | null;
  billableMinutes: number; lines: QuoteLine[]; subtotal: Money; tax: Money; taxLabel: string | null; alreadyPaid: Money | null;
  total: Money; calculatedAt: string; expiresAt: string;
}
export interface ParkingPaymentEvent {
  type: PaymentEventType; status: PaymentStatus; amount: Money | null; method: PaymentMethod | null; reference: string | null;
  reason: string | null; actor: string | null; at: string;
}
export interface ParkingReceipt {
  id: UUID; paymentId: UUID; receiptNumber: string; issuedAt: string; payerName: string | null; societyName: string;
  vehicleNumber: string | null; lines: QuoteLine[]; subtotal: Money; tax: Money; taxLabel: string | null; total: Money; issuedBy: string | null;
}
export interface ParkingPayment {
  id: UUID; status: PaymentStatus; amount: Money; method: PaymentMethod | null; purpose: PaymentPurpose; sessionId: UUID | null;
  permitId: UUID | null; vehicleNumber: string | null; description: string | null; reference: string | null; createdAt: string;
  paidAt: string | null; recordedBy: string | null; confirmedBy: string | null; statusReason: string | null;
  receipt: ParkingReceipt | null; history: ParkingPaymentEvent[];
}

export interface SlotCounts {
  total: number; inService: number; outOfService: number; allocated: number; unallocated: number; occupied: number;
  vacant: number; reserved: number; available: number;
}
export interface ParkingOverview {
  generatedAt: string; slots: SlotCounts; registeredVehicles: number; pendingVehicles: number; vehiclesInside: number;
  activeAllocations: number; activePermits: number; expiredPermits: number; pendingRequests: number; overstays: number;
  todayEntries: number; todayExits: number; pendingPayments: number; pendingAmount: Money; revenueToday: Money; revenueThisMonth: Money;
}
export interface AreaOccupancy { area: AreaRef; code: string; usage: ParkingUsage; active: boolean; slots: SlotCounts; occupancyPercent: number }
export interface UsageOccupancy { usage: ParkingUsage; slots: SlotCounts }
export interface OccupancyReport { generatedAt: string; total: SlotCounts; areas: AreaOccupancy[]; usages: UsageOccupancy[] }
export interface SessionsReport {
  from: string; to: string; totalSessions: number; byCategory: Record<string, number>; paidSessions: number; overrideEntries: number;
  overstays: number; averageDurationMinutes: number; sessions: Page<ParkingSession>;
}
export interface AmountCount { key: string; amount: Money; count: number }
export interface RevenueReport {
  from: string; to: string; currency: string; collected: Money; collectedCount: number; refunded: Money; waived: Money; net: Money;
  pendingAmount: Money; pendingCount: number; byMethod: AmountCount[]; byPurpose: AmountCount[]; daily: AmountCount[]; monthly: AmountCount[];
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
