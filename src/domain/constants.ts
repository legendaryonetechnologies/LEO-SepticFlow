import type {
  BookingCategory,
  ChargeBasis,
  DemoRoleId,
  ModuleKey,
  PermissionAction,
  ShiftLabel,
  SiteRequestType,
} from './types'

export interface RoleDefinition {
  id: DemoRoleId
  label: string
  shortLabel: string
  description: string
  permissions: Partial<Record<ModuleKey, PermissionAction[]>>
}

const ALL_ACTIONS: PermissionAction[] = [
  'view',
  'create',
  'edit',
  'approve',
  'review',
  'archive',
  'export',
  'configure',
]

export const ROLE_DEFINITIONS: Record<DemoRoleId, RoleDefinition> = {
  super_admin: {
    id: 'super_admin',
    label: 'Super Admin (Demo)',
    shortLabel: 'Super Admin',
    description: 'Full cross-branch administrative access across all modules and settings.',
    permissions: {
      dashboard: ['view', 'export'],
      sites: ALL_ACTIONS,
      bookings: ALL_ACTIONS,
      roster: ALL_ACTIONS,
      workRecords: ALL_ACTIONS,
      disposal: ALL_ACTIONS,
      invoices: ALL_ACTIONS,
      reports: ['view', 'export'],
      assistant: ['view'],
      communications: ['view', 'create', 'edit', 'archive'],
      settings: ALL_ACTIONS,
    },
  },
  business_admin: {
    id: 'business_admin',
    label: 'Business Admin (Demo)',
    shortLabel: 'Business Admin',
    description: 'Operations, approvals, reporting, and branch configuration.',
    permissions: {
      dashboard: ['view', 'export'],
      sites: ['view', 'create', 'edit', 'archive', 'export'],
      bookings: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
      roster: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
      workRecords: ['view', 'create', 'edit', 'review', 'approve', 'archive', 'export'],
      disposal: ['view', 'create', 'edit', 'review', 'approve', 'archive', 'export'],
      invoices: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
      reports: ['view', 'export'],
      assistant: ['view'],
      communications: ['view', 'create', 'edit', 'archive'],
      settings: ['view', 'configure'],
    },
  },
  service_operator: {
    id: 'service_operator',
    label: 'Service Operator',
    shortLabel: 'Operator',
    description: 'Coordinates sites, work completion records, and disposal documentation.',
    permissions: {
      dashboard: ['view'],
      sites: ['view', 'create', 'edit'],
      bookings: ['view'],
      roster: ['view'],
      workRecords: ['view', 'create', 'edit', 'review'],
      disposal: ['view', 'create', 'edit', 'review'],
      reports: ['view'],
      assistant: ['view'],
      communications: ['view', 'create'],
    },
  },
  booking_clerk: {
    id: 'booking_clerk',
    label: 'Booking Clerk',
    shortLabel: 'Booking Clerk',
    description: 'Manages service sites, estimates, quotes, and customer notifications.',
    permissions: {
      dashboard: ['view'],
      sites: ['view', 'create', 'edit', 'export'],
      bookings: ['view', 'create', 'edit', 'export'],
      roster: ['view'],
      invoices: ['view'],
      reports: ['view'],
      assistant: ['view'],
      communications: ['view', 'create', 'edit'],
    },
  },
  dispatcher: {
    id: 'dispatcher',
    label: 'Dispatcher',
    shortLabel: 'Dispatcher',
    description: 'Allocates vehicles and crew, manages shift calendar and maintenance holds.',
    permissions: {
      dashboard: ['view'],
      sites: ['view'],
      bookings: ['view', 'edit'],
      roster: ['view', 'create', 'edit', 'approve', 'export'],
      workRecords: ['view', 'create', 'edit'],
      disposal: ['view'],
      reports: ['view', 'export'],
      assistant: ['view'],
      communications: ['view', 'create'],
    },
  },
  field_staff_demo: {
    id: 'field_staff_demo',
    label: 'Field Staff (Demo)',
    shortLabel: 'Field Staff',
    description: 'Enters administrative completion notes and disposal receipt references.',
    permissions: {
      dashboard: ['view'],
      sites: ['view'],
      roster: ['view'],
      workRecords: ['view', 'create', 'edit'],
      disposal: ['view', 'create', 'edit'],
      assistant: ['view'],
    },
  },
  accounts: {
    id: 'accounts',
    label: 'Accounts',
    shortLabel: 'Accounts',
    description: 'Issues demo invoices, records payments, reconciles balances and exports reports.',
    permissions: {
      dashboard: ['view', 'export'],
      sites: ['view'],
      bookings: ['view', 'export'],
      workRecords: ['view'],
      disposal: ['view', 'export'],
      invoices: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
      reports: ['view', 'export'],
      assistant: ['view'],
      communications: ['view', 'create'],
    },
  },
  employee: {
    id: 'employee',
    label: 'Employee (View Only)',
    shortLabel: 'Employee',
    description: 'Read-only access to daily schedule, sites, and simulated assistant.',
    permissions: {
      dashboard: ['view'],
      sites: ['view'],
      bookings: ['view'],
      roster: ['view'],
      workRecords: ['view'],
      disposal: ['view'],
      assistant: ['view'],
    },
  },
}

export const ROLE_LIST: RoleDefinition[] = Object.values(ROLE_DEFINITIONS)

export function hasPermission(
  role: DemoRoleId,
  module: ModuleKey,
  action: PermissionAction
): boolean {
  const def = ROLE_DEFINITIONS[role]
  if (!def) return false
  const allowed = def.permissions[module]
  if (!allowed) return false
  return allowed.includes(action)
}

export const SITE_REQUEST_TYPES: SiteRequestType[] = [
  'Routine Cleaning',
  'Scheduled De-sludging',
  'Follow-up Visit',
  'Commercial Contract',
  'Urgent Slot Request',
]

export const BOOKING_CATEGORIES: BookingCategory[] = [
  'Residential Tank Visit',
  'Commercial Tank Visit',
  'Community Block Visit',
  'Institutional Block Visit',
  'Scheduled Contract Visit',
]

export const CHARGE_BASES: ChargeBasis[] = [
  'Per Load',
  'Per 1,000 L',
  'Flat Visit',
  'Per Hour',
]

export const SHIFT_LABELS: ShiftLabel[] = [
  'Morning (06:00–12:00)',
  'Afternoon (12:00–18:00)',
  'Evening (18:00–22:00)',
  'Full Day (08:00–17:00)',
]

export const PAYMENT_LABELS = [
  'Cash Demo',
  'Bank Transfer Demo',
  'UPI Demo',
  'Cheque Demo',
  'Deposit Applied',
] as const

export const EXCEPTION_STATUS_LABELS: Record<string, string> = {
  none: 'No Exception',
  minor_delay: 'Minor Delay',
  access_blocked: 'Access Blocked',
  quantity_mismatch: 'Quantity Mismatch',
  doc_missing: 'Disposal Doc Missing',
  requires_review: 'Requires Review',
}
