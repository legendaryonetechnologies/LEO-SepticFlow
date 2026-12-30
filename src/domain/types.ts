export const SCHEMA_VERSION = 1

export type DemoRoleId =
  | 'super_admin'
  | 'business_admin'
  | 'service_operator'
  | 'booking_clerk'
  | 'dispatcher'
  | 'field_staff_demo'
  | 'accounts'
  | 'employee'

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'approve'
  | 'review'
  | 'archive'
  | 'export'
  | 'configure'

export type ModuleKey =
  | 'dashboard'
  | 'sites'
  | 'bookings'
  | 'roster'
  | 'workRecords'
  | 'disposal'
  | 'invoices'
  | 'reports'
  | 'assistant'
  | 'communications'
  | 'settings'

export type BranchId = string

export interface Branch {
  id: BranchId
  code: string
  name: string
  regionLabel: string
  managerAlias: string
  phoneAlias: string
  workingHours: string
  active: boolean
}

export type SiteRequestType =
  | 'Routine Cleaning'
  | 'Scheduled De-sludging'
  | 'Follow-up Visit'
  | 'Commercial Contract'
  | 'Urgent Slot Request'

export type SiteStatus = 'active' | 'pending_review' | 'on_hold' | 'archived'

export interface ServiceSite {
  id: string
  refCode: string
  branchId: BranchId
  customerName: string
  siteLabel: string
  requestType: SiteRequestType
  contactAlias: string
  accessWindow: string
  serviceNotes: string
  capacityBand: string
  status: SiteStatus
  lastServiceDate?: string
  createdAt: string
  updatedAt: string
}

export type BookingCategory =
  | 'Residential Tank Visit'
  | 'Commercial Tank Visit'
  | 'Community Block Visit'
  | 'Institutional Block Visit'
  | 'Scheduled Contract Visit'

export type ChargeBasis = 'Per Load' | 'Per 1,000 L' | 'Flat Visit' | 'Per Hour'

export type QuoteApprovalStatus = 'draft' | 'pending' | 'approved' | 'rejected'

export type BookingStatus =
  | 'quote_draft'
  | 'quote_approved'
  | 'confirmed'
  | 'allocated'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'archived'

export interface BookingLineItem {
  id: string
  description: string
  quantity: number
  unit: string
  rate: number
}

export interface BookingEstimate {
  id: string
  refCode: string
  branchId: BranchId
  siteId: string
  serviceCategory: BookingCategory
  quantity: number
  chargeBasis: ChargeBasis
  unitRate: number
  lineItems: BookingLineItem[]
  plannedStart: string
  plannedEnd: string
  estimatedAmount: number
  discountAmount: number
  taxRatePercent: number
  taxAmount: number
  totalAmount: number
  quoteApproval: QuoteApprovalStatus
  approvedByRole?: DemoRoleId
  approvedAt?: string
  status: BookingStatus
  notes: string
  createdAt: string
  updatedAt: string
}

export type VehicleStatus = 'available' | 'scheduled' | 'maintenance_hold' | 'inactive'

export interface Vehicle {
  id: string
  code: string
  label: string
  branchId: BranchId
  capacityLitres: number
  status: VehicleStatus
  notes: string
}

export interface CrewMember {
  id: string
  code: string
  nameAlias: string
  branchId: BranchId
  roleLabel: string
  shiftPreference: ShiftLabel
  active: boolean
}

export type ShiftLabel = 'Morning (06:00–12:00)' | 'Afternoon (12:00–18:00)' | 'Evening (18:00–22:00)' | 'Full Day (08:00–17:00)'

export type RosterStatus = 'scheduled' | 'in_service' | 'completed' | 'maintenance_hold' | 'cancelled' | 'archived'

export interface VehicleRosterEntry {
  id: string
  refCode: string
  branchId: BranchId
  vehicleId: string
  crewNames: string[]
  shift: ShiftLabel
  bookingId?: string
  startTime: string
  endTime: string
  scheduledHours: number
  maintenanceHold: boolean
  holdReason?: string
  status: RosterStatus
  notes: string
  createdAt: string
  updatedAt: string
}

export type ExceptionStatus = 'none' | 'minor_delay' | 'access_blocked' | 'quantity_mismatch' | 'doc_missing' | 'requires_review'

export type WorkRecordStatus = 'recorded' | 'pending_review' | 'reviewed' | 'rejected' | 'reopened' | 'archived'

export interface ServiceWorkRecord {
  id: string
  refCode: string
  branchId: BranchId
  bookingId: string
  rosterEntryId?: string
  vehicleId: string
  crewNames: string[]
  actualStart: string
  actualEnd: string
  enteredQuantity: number
  quantityUnit: string
  observation: string
  completionNote: string
  exceptionStatus: ExceptionStatus
  exceptionDetail?: string
  status: WorkRecordStatus
  reviewedByRole?: DemoRoleId
  reviewedAt?: string
  reviewNote?: string
  createdAt: string
  updatedAt: string
}

export type DisposalReviewStatus = 'missing' | 'pending_review' | 'reviewed' | 'discrepancy' | 'archived'

export interface DisposalRecord {
  id: string
  refCode: string
  branchId: BranchId
  workRecordId: string
  bookingId: string
  disposalLocationLabel: string
  receiptReference: string
  recordedQuantity: number
  quantityUnit: string
  disposalDate: string
  staffAlias: string
  reviewStatus: DisposalReviewStatus
  discrepancyNote?: string
  reviewNote?: string
  reviewedByRole?: DemoRoleId
  reviewedAt?: string
  createdAt: string
  updatedAt: string
}

export type InvoiceStatus = 'draft' | 'posted' | 'partially_paid' | 'paid' | 'overdue' | 'void_reversed' | 'archived'

export type PaymentLabel = 'Cash Demo' | 'Bank Transfer Demo' | 'UPI Demo' | 'Cheque Demo' | 'Deposit Applied'

export interface InvoiceExtraCharge {
  id: string
  label: string
  amount: number
}

export interface InvoicePayment {
  id: string
  date: string
  amount: number
  method: PaymentLabel
  reference: string
  note?: string
}

export interface InvoiceRecord {
  id: string
  refCode: string
  branchId: BranchId
  workRecordId: string
  bookingId: string
  siteId: string
  customerName: string
  siteLabel: string
  issueDate: string
  dueDate: string
  agreedRate: number
  billedQuantity: number
  chargeBasis: ChargeBasis
  baseAmount: number
  extras: InvoiceExtraCharge[]
  extrasTotal: number
  discountAmount: number
  depositApplied: number
  taxLabel: string
  taxRatePercent: number
  taxAmount: number
  totalAmount: number
  paidAmount: number
  balanceAmount: number
  lastPaymentLabel?: PaymentLabel
  payments: InvoicePayment[]
  status: InvoiceStatus
  reversalReason?: string
  reversedAt?: string
  notes: string
  createdAt: string
  updatedAt: string
}

export interface RateCardItem {
  id: string
  serviceCategory: BookingCategory
  chargeBasis: ChargeBasis
  defaultRate: number
  defaultTaxRate: number
  active: boolean
}

export type CommunicationChannel = 'whatsapp_demo' | 'sms_demo' | 'internal_reminder'
export type CommunicationStatus = 'draft' | 'reviewed' | 'simulated_sent' | 'archived'

export interface CommunicationMessage {
  id: string
  refCode: string
  branchId: BranchId
  channel: CommunicationChannel
  recipientAlias: string
  relatedEntityType: 'booking' | 'work_record' | 'disposal' | 'invoice' | 'site'
  relatedEntityRef: string
  subject: string
  body: string
  status: CommunicationStatus
  createdAt: string
  updatedAt: string
}

export interface AuditLogEntry {
  id: string
  timestamp: string
  branchId: BranchId
  actorRole: DemoRoleId
  module: ModuleKey
  action: string
  entityRef: string
  summary: string
}

export interface NotificationItem {
  id: string
  title: string
  detail: string
  severity: 'info' | 'warning' | 'error'
  branchId: BranchId
  linkTo: string
  createdAt: string
  read: boolean
}

export interface NotificationTemplate {
  id: string
  key: 'booking_confirmed' | 'vehicle_dispatched' | 'service_completed' | 'disposal_missing' | 'invoice_issued'
  label: string
  body: string
}

export interface AppSettings {
  companyName: string
  productName: string
  tagline: string
  officialWebsite: string
  gstinDemoPlaceholder: string
  addressLabel: string
  contactAlias: string
  currencySymbol: string
  defaultTaxLabel: string
  defaultTaxRatePercent: number
  invoiceDueDays: number
  numberingPrefix: {
    site: string
    booking: string
    roster: string
    workRecord: string
    disposal: string
    invoice: string
    comm: string
  }
  workingHoursLabel: string
  theme: 'light' | 'dark'
  dateFormatNote: string
  printFooterNote: string
  disposalLocations: string[]
  templates: NotificationTemplate[]
}

export interface AppDataSnapshot {
  schemaVersion: number
  exportedAt: string
  branches: Branch[]
  sites: ServiceSite[]
  bookings: BookingEstimate[]
  vehicles: Vehicle[]
  crew: CrewMember[]
  roster: VehicleRosterEntry[]
  workRecords: ServiceWorkRecord[]
  disposals: DisposalRecord[]
  invoices: InvoiceRecord[]
  rateCards: RateCardItem[]
  communications: CommunicationMessage[]
  auditLogs: AuditLogEntry[]
  notifications: NotificationItem[]
  settings: AppSettings
}
