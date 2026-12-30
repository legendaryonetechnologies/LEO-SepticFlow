import { create } from 'zustand'
import type {
  AppDataSnapshot,
  AppSettings,
  AuditLogEntry,
  BookingEstimate,
  Branch,
  CommunicationMessage,
  DemoRoleId,
  DisposalRecord,
  InvoiceExtraCharge,
  InvoicePayment,
  InvoiceRecord,
  ModuleKey,
  NotificationItem,
  RateCardItem,
  ServiceSite,
  ServiceWorkRecord,
  VehicleRosterEntry,
} from '@/domain/types'
import { repository } from '@/data/repository'
import {
  calculateHoursBetween,
  calculateInvoiceTotals,
  calculateQuoteTotals,
  findVehicleConflicts,
} from '@/domain/calculations'
import { roundMoney } from '@/utils/format'

export interface ToastMessage {
  id: string
  title: string
  description?: string
  type: 'success' | 'error' | 'info' | 'warning'
}

interface ActionResult<T = void> {
  ok: boolean
  error?: string
  data?: T
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

function nextRef(prefix: string, existingCount: number, base = 1001): string {
  return `${prefix}-${base + existingCount + 1}`
}

const initialSnapshot = repository.load()

export interface AppStore extends AppDataSnapshot {
  activeRole: DemoRoleId
  activeBranchId: string // 'all' or branch.id
  toasts: ToastMessage[]

  // Session & UI
  setActiveRole: (role: DemoRoleId) => void
  setActiveBranchId: (branchId: string) => void
  toggleTheme: () => void
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void
  dismissToast: (id: string) => void
  markNotificationRead: (id: string) => void
  markAllNotificationsRead: () => void

  // Module 01: Sites
  createSite: (input: Omit<ServiceSite, 'id' | 'refCode' | 'createdAt' | 'updatedAt'>) => ActionResult<ServiceSite>
  updateSite: (id: string, patch: Partial<Omit<ServiceSite, 'id' | 'refCode' | 'createdAt'>>) => ActionResult
  duplicateSite: (id: string) => ActionResult<ServiceSite>
  archiveSite: (id: string, restore?: boolean) => ActionResult

  // Module 02: Bookings
  createBooking: (
    input: Omit<
      BookingEstimate,
      'id' | 'refCode' | 'estimatedAmount' | 'taxAmount' | 'totalAmount' | 'createdAt' | 'updatedAt'
    >
  ) => ActionResult<BookingEstimate>
  updateBooking: (id: string, patch: Partial<BookingEstimate>) => ActionResult
  approveQuote: (id: string, approve: boolean, reason?: string) => ActionResult
  cancelBooking: (id: string, reason?: string) => ActionResult
  duplicateBooking: (id: string) => ActionResult<BookingEstimate>
  archiveBooking: (id: string, restore?: boolean) => ActionResult

  // Module 03: Roster
  allocateRoster: (
    input: Omit<VehicleRosterEntry, 'id' | 'refCode' | 'scheduledHours' | 'createdAt' | 'updatedAt'>
  ) => ActionResult<VehicleRosterEntry>
  updateRoster: (id: string, patch: Partial<VehicleRosterEntry>) => ActionResult
  releaseRosterHold: (id: string) => ActionResult
  archiveRoster: (id: string, restore?: boolean) => ActionResult

  // Module 04: Work Records
  createWorkRecord: (
    input: Omit<ServiceWorkRecord, 'id' | 'refCode' | 'status' | 'createdAt' | 'updatedAt'>
  ) => ActionResult<ServiceWorkRecord>
  updateWorkRecord: (id: string, patch: Partial<ServiceWorkRecord>) => ActionResult
  reviewWorkRecord: (
    id: string,
    decision: 'reviewed' | 'rejected' | 'reopened',
    note: string
  ) => ActionResult
  archiveWorkRecord: (id: string, restore?: boolean) => ActionResult

  // Module 05: Disposal Documentation
  createDisposalRecord: (
    input: Omit<DisposalRecord, 'id' | 'refCode' | 'createdAt' | 'updatedAt'>
  ) => ActionResult<DisposalRecord>
  updateDisposalRecord: (id: string, patch: Partial<DisposalRecord>) => ActionResult
  reviewDisposalRecord: (
    id: string,
    decision: 'reviewed' | 'discrepancy' | 'pending_review',
    note: string
  ) => ActionResult
  archiveDisposalRecord: (id: string, restore?: boolean) => ActionResult

  // Module 06: Invoices
  generateInvoiceFromWorkRecord: (params: {
    workRecordId: string
    extras?: InvoiceExtraCharge[]
    discountAmount?: number
    depositApplied?: number
    taxRatePercent?: number
    notes?: string
  }) => ActionResult<InvoiceRecord>
  updateInvoice: (id: string, patch: Partial<InvoiceRecord>) => ActionResult
  postInvoice: (id: string) => ActionResult
  recordPayment: (id: string, payment: Omit<InvoicePayment, 'id'>) => ActionResult
  reverseInvoice: (id: string, reason: string) => ActionResult
  archiveInvoice: (id: string, restore?: boolean) => ActionResult

  // Communications
  createCommunication: (
    input: Omit<CommunicationMessage, 'id' | 'refCode' | 'createdAt' | 'updatedAt'>
  ) => ActionResult<CommunicationMessage>
  updateCommunication: (id: string, patch: Partial<CommunicationMessage>) => ActionResult
  archiveCommunication: (id: string, restore?: boolean) => ActionResult

  // Settings & Branches & Rate Cards
  updateSettings: (patch: Partial<AppSettings>) => void
  upsertBranch: (branch: Branch) => void
  upsertRateCard: (rateCard: RateCardItem) => void
  bulkImportSites: (sites: Omit<ServiceSite, 'id' | 'refCode' | 'createdAt' | 'updatedAt'>[]) => ActionResult<{ added: number }>

  // Backup / Restore / Reset
  getSnapshot: () => AppDataSnapshot
  restoreFromBackup: (raw: unknown) => ActionResult
  resetDemoData: () => void
}

function persistState(state: AppStore): void {
  repository.save({
    schemaVersion: state.schemaVersion,
    exportedAt: new Date().toISOString(),
    branches: state.branches,
    sites: state.sites,
    bookings: state.bookings,
    vehicles: state.vehicles,
    crew: state.crew,
    roster: state.roster,
    workRecords: state.workRecords,
    disposals: state.disposals,
    invoices: state.invoices,
    rateCards: state.rateCards,
    communications: state.communications,
    auditLogs: state.auditLogs,
    notifications: state.notifications,
    settings: state.settings,
  })
}

function makeAudit(
  actorRole: DemoRoleId,
  branchId: string,
  module: ModuleKey,
  action: string,
  entityRef: string,
  summary: string
): AuditLogEntry {
  return {
    id: makeId('aud'),
    timestamp: new Date().toISOString(),
    branchId,
    actorRole,
    module,
    action,
    entityRef,
    summary,
  }
}

export const useAppStore = create<AppStore>((set, get) => ({
  ...initialSnapshot,
  activeRole: 'super_admin',
  activeBranchId: 'all',
  toasts: [],

  setActiveRole: (role) => {
    set({ activeRole: role })
    get().pushToast({
      title: 'Demo role switched',
      description: `Now viewing as ${role.replace(/_/g, ' ')} (demo only — not real auth).`,
      type: 'info',
    })
  },

  setActiveBranchId: (branchId) => set({ activeBranchId: branchId }),

  toggleTheme: () => {
    set((state) => {
      const nextTheme: 'light' | 'dark' = state.settings.theme === 'dark' ? 'light' : 'dark'
      const next = { ...state, settings: { ...state.settings, theme: nextTheme } }
      persistState(next)
      return { settings: next.settings }
    })
  },

  pushToast: (toast) => {
    const id = makeId('tst')
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }))
    setTimeout(() => {
      get().dismissToast(id)
    }, 4200)
  },

  dismissToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),

  markNotificationRead: (id) => {
    set((state) => {
      const notifications = state.notifications.map((n) => (n.id === id ? { ...n, read: true } : n))
      const next = { ...state, notifications }
      persistState(next)
      return { notifications }
    })
  },

  markAllNotificationsRead: () => {
    set((state) => {
      const notifications = state.notifications.map((n) => ({ ...n, read: true }))
      const next = { ...state, notifications }
      persistState(next)
      return { notifications }
    })
  },

  // --- Module 01: Sites ---
  createSite: (input) => {
    const state = get()
    const duplicate = state.sites.find(
      (s) =>
        s.branchId === input.branchId &&
        s.customerName.toLowerCase() === input.customerName.toLowerCase() &&
        s.siteLabel.toLowerCase() === input.siteLabel.toLowerCase() &&
        s.status !== 'archived'
    )
    if (duplicate) {
      return { ok: false, error: `Site "${input.siteLabel}" already exists for this customer (${duplicate.refCode}).` }
    }
    const now = new Date().toISOString()
    const site: ServiceSite = {
      ...input,
      id: makeId('site'),
      refCode: nextRef(state.settings.numberingPrefix.site, state.sites.length, 1000),
      createdAt: now,
      updatedAt: now,
    }
    set((s) => {
      const sites = [site, ...s.sites]
      const auditLogs = [
        makeAudit(s.activeRole, site.branchId, 'sites', 'CREATED', site.refCode, `Added site "${site.siteLabel}" for ${site.customerName}.`),
        ...s.auditLogs,
      ]
      const next = { ...s, sites, auditLogs }
      persistState(next)
      return { sites, auditLogs }
    })
    get().pushToast({ title: 'Service site created', description: `${site.refCode} · ${site.customerName}`, type: 'success' })
    return { ok: true, data: site }
  },

  updateSite: (id, patch) => {
    const now = new Date().toISOString()
    set((s) => {
      const target = s.sites.find((x) => x.id === id)
      if (!target) return s
      const sites = s.sites.map((x) => (x.id === id ? { ...x, ...patch, updatedAt: now } : x))
      const auditLogs = [
        makeAudit(s.activeRole, target.branchId, 'sites', 'UPDATED', target.refCode, `Updated service site ${target.refCode}.`),
        ...s.auditLogs,
      ]
      const next = { ...s, sites, auditLogs }
      persistState(next)
      return { sites, auditLogs }
    })
    get().pushToast({ title: 'Service site updated', type: 'success' })
    return { ok: true }
  },

  duplicateSite: (id) => {
    const s = get()
    const src = s.sites.find((x) => x.id === id)
    if (!src) return { ok: false, error: 'Site not found.' }
    return s.createSite({
      branchId: src.branchId,
      customerName: src.customerName,
      siteLabel: `${src.siteLabel} (Copy)`,
      requestType: src.requestType,
      contactAlias: src.contactAlias,
      accessWindow: src.accessWindow,
      capacityBand: src.capacityBand,
      serviceNotes: src.serviceNotes,
      status: 'pending_review',
    })
  },

  archiveSite: (id, restore = false) => {
    const s = get()
    const target = s.sites.find((x) => x.id === id)
    if (!target) return { ok: false, error: 'Site not found.' }
    if (!restore) {
      const activeBookings = s.bookings.some(
        (b) => b.siteId === id && ['quote_approved', 'confirmed', 'allocated', 'in_progress'].includes(b.status)
      )
      if (activeBookings) {
        return { ok: false, error: 'Cannot archive a site with active/scheduled bookings.' }
      }
    }
    return s.updateSite(id, { status: restore ? 'active' : 'archived' })
  },

  // --- Module 02: Bookings ---
  createBooking: (input) => {
    const s = get()
    const site = s.sites.find((x) => x.id === input.siteId)
    if (!site) return { ok: false, error: 'Selected service site does not exist.' }
    const totals = calculateQuoteTotals(
      input.quantity,
      input.unitRate,
      input.lineItems,
      input.discountAmount,
      input.taxRatePercent
    )
    const now = new Date().toISOString()
    const booking: BookingEstimate = {
      ...input,
      id: makeId('bkg'),
      refCode: nextRef(s.settings.numberingPrefix.booking, s.bookings.length, 2400),
      estimatedAmount: totals.subtotal,
      taxAmount: totals.taxAmount,
      totalAmount: totals.totalAmount,
      createdAt: now,
      updatedAt: now,
    }
    set((state) => {
      const bookings = [booking, ...state.bookings]
      const auditLogs = [
        makeAudit(
          state.activeRole,
          booking.branchId,
          'bookings',
          'CREATED',
          booking.refCode,
          `Created booking/estimate for ${site.customerName} (${totals.totalAmount.toLocaleString('en-IN')}).`
        ),
        ...state.auditLogs,
      ]
      const next = { ...state, bookings, auditLogs }
      persistState(next)
      return { bookings, auditLogs }
    })
    get().pushToast({ title: 'Booking created', description: `${booking.refCode} saved.`, type: 'success' })
    return { ok: true, data: booking }
  },

  updateBooking: (id, patch) => {
    const s = get()
    const target = s.bookings.find((b) => b.id === id)
    if (!target) return { ok: false, error: 'Booking not found.' }
    const merged = { ...target, ...patch }
    const totals = calculateQuoteTotals(
      merged.quantity,
      merged.unitRate,
      merged.lineItems,
      merged.discountAmount,
      merged.taxRatePercent
    )
    const now = new Date().toISOString()
    set((state) => {
      const bookings = state.bookings.map((b) =>
        b.id === id
          ? {
              ...merged,
              estimatedAmount: totals.subtotal,
              taxAmount: totals.taxAmount,
              totalAmount: totals.totalAmount,
              updatedAt: now,
            }
          : b
      )
      const auditLogs = [
        makeAudit(state.activeRole, target.branchId, 'bookings', 'UPDATED', target.refCode, `Updated booking ${target.refCode}.`),
        ...state.auditLogs,
      ]
      const next = { ...state, bookings, auditLogs }
      persistState(next)
      return { bookings, auditLogs }
    })
    return { ok: true }
  },

  approveQuote: (id, approve, reason) => {
    const s = get()
    const target = s.bookings.find((b) => b.id === id)
    if (!target) return { ok: false, error: 'Booking not found.' }
    const now = new Date().toISOString()
    set((state) => {
      const bookings = state.bookings.map((b) =>
        b.id === id
          ? {
              ...b,
              quoteApproval: approve ? ('approved' as const) : ('rejected' as const),
              status: approve ? ('confirmed' as const) : ('quote_draft' as const),
              approvedByRole: state.activeRole,
              approvedAt: now,
              notes: reason ? `${b.notes ? b.notes + ' | ' : ''}${reason}` : b.notes,
              updatedAt: now,
            }
          : b
      )
      const auditLogs = [
        makeAudit(
          state.activeRole,
          target.branchId,
          'bookings',
          approve ? 'QUOTE_APPROVED' : 'QUOTE_REJECTED',
          target.refCode,
          `${approve ? 'Approved' : 'Rejected'} quote for ${target.refCode}.`
        ),
        ...state.auditLogs,
      ]
      const next = { ...state, bookings, auditLogs }
      persistState(next)
      return { bookings, auditLogs }
    })
    get().pushToast({
      title: approve ? 'Quote approved & booking confirmed' : 'Quote rejected',
      description: target.refCode,
      type: approve ? 'success' : 'warning',
    })
    return { ok: true }
  },

  cancelBooking: (id, reason) => {
    const s = get()
    const target = s.bookings.find((b) => b.id === id)
    if (!target) return { ok: false, error: 'Booking not found.' }
    const hasInvoice = s.invoices.some(
      (i) => i.bookingId === id && i.status !== 'void_reversed' && i.status !== 'archived'
    )
    if (hasInvoice) {
      return { ok: false, error: 'Cannot cancel booking with an active invoice. Reverse the invoice first.' }
    }
    const now = new Date().toISOString()
    set((state) => {
      const bookings = state.bookings.map((b) =>
        b.id === id
          ? { ...b, status: 'cancelled' as const, notes: reason ? `${b.notes} [Cancelled: ${reason}]` : b.notes, updatedAt: now }
          : b
      )
      const roster = state.roster.map((r) =>
        r.bookingId === id && r.status === 'scheduled' ? { ...r, status: 'cancelled' as const, updatedAt: now } : r
      )
      const auditLogs = [
        makeAudit(state.activeRole, target.branchId, 'bookings', 'CANCELLED', target.refCode, `Cancelled booking ${target.refCode}.`),
        ...state.auditLogs,
      ]
      const next = { ...state, bookings, roster, auditLogs }
      persistState(next)
      return { bookings, roster, auditLogs }
    })
    get().pushToast({ title: 'Booking cancelled', description: target.refCode, type: 'warning' })
    return { ok: true }
  },

  duplicateBooking: (id) => {
    const s = get()
    const src = s.bookings.find((b) => b.id === id)
    if (!src) return { ok: false, error: 'Booking not found.' }
    return s.createBooking({
      branchId: src.branchId,
      siteId: src.siteId,
      serviceCategory: src.serviceCategory,
      quantity: src.quantity,
      chargeBasis: src.chargeBasis,
      unitRate: src.unitRate,
      lineItems: src.lineItems.map((li) => ({ ...li, id: makeId('li') })),
      plannedStart: src.plannedStart,
      plannedEnd: src.plannedEnd,
      discountAmount: src.discountAmount,
      taxRatePercent: src.taxRatePercent,
      quoteApproval: 'draft',
      status: 'quote_draft',
      notes: `${src.notes ? src.notes + ' ' : ''}(Duplicated from ${src.refCode})`,
    })
  },

  archiveBooking: (id, restore = false) => {
    const s = get()
    const target = s.bookings.find((b) => b.id === id)
    if (!target) return { ok: false, error: 'Booking not found.' }
    return s.updateBooking(id, { status: restore ? 'confirmed' : 'archived' })
  },

  // --- Module 03: Roster ---
  allocateRoster: (input) => {
    const s = get()
    const conflicts = findVehicleConflicts(s.roster, {
      vehicleId: input.vehicleId,
      startTime: input.startTime,
      endTime: input.endTime,
      crewNames: input.crewNames,
    })
    if (conflicts.length > 0) {
      return { ok: false, error: conflicts[0].reason }
    }
    const vehicle = s.vehicles.find((v) => v.id === input.vehicleId)
    if (vehicle?.status === 'maintenance_hold' && !input.maintenanceHold) {
      return { ok: false, error: `${vehicle.code} is currently on maintenance hold. Clear the hold before allocating a booking.` }
    }
    const now = new Date().toISOString()
    const entry: VehicleRosterEntry = {
      ...input,
      id: makeId('rst'),
      refCode: nextRef(s.settings.numberingPrefix.roster, s.roster.length, 300),
      scheduledHours: calculateHoursBetween(input.startTime, input.endTime),
      createdAt: now,
      updatedAt: now,
    }
    set((state) => {
      const roster = [entry, ...state.roster]
      const bookings = input.bookingId
        ? state.bookings.map((b) =>
            b.id === input.bookingId && ['confirmed', 'quote_approved'].includes(b.status)
              ? { ...b, status: 'allocated' as const, updatedAt: now }
              : b
          )
        : state.bookings
      const vehicles = state.vehicles.map((v) =>
        v.id === input.vehicleId
          ? {
              ...v,
              status: input.maintenanceHold ? ('maintenance_hold' as const) : ('scheduled' as const),
            }
          : v
      )
      const auditLogs = [
        makeAudit(
          state.activeRole,
          entry.branchId,
          'roster',
          input.maintenanceHold ? 'HOLD_CREATED' : 'ALLOCATED',
          entry.refCode,
          input.maintenanceHold
            ? `Placed maintenance hold on ${vehicle?.code ?? input.vehicleId}.`
            : `Allocated ${vehicle?.code ?? input.vehicleId} (${entry.crewNames.join(', ')}) for ${entry.scheduledHours} hrs.`
        ),
        ...state.auditLogs,
      ]
      const next = { ...state, roster, bookings, vehicles, auditLogs }
      persistState(next)
      return { roster, bookings, vehicles, auditLogs }
    })
    get().pushToast({
      title: input.maintenanceHold ? 'Maintenance hold recorded' : 'Vehicle & crew allocated',
      description: entry.refCode,
      type: 'success',
    })
    return { ok: true, data: entry }
  },

  updateRoster: (id, patch) => {
    const s = get()
    const target = s.roster.find((r) => r.id === id)
    if (!target) return { ok: false, error: 'Roster entry not found.' }
    const merged = { ...target, ...patch }
    if (merged.status !== 'cancelled' && merged.status !== 'archived') {
      const conflicts = findVehicleConflicts(s.roster, {
        id,
        vehicleId: merged.vehicleId,
        startTime: merged.startTime,
        endTime: merged.endTime,
        crewNames: merged.crewNames,
      })
      if (conflicts.length > 0) return { ok: false, error: conflicts[0].reason }
    }
    const now = new Date().toISOString()
    set((state) => {
      const roster = state.roster.map((r) =>
        r.id === id
          ? {
              ...merged,
              scheduledHours: calculateHoursBetween(merged.startTime, merged.endTime),
              updatedAt: now,
            }
          : r
      )
      const auditLogs = [
        makeAudit(state.activeRole, target.branchId, 'roster', 'UPDATED', target.refCode, `Updated roster entry ${target.refCode}.`),
        ...state.auditLogs,
      ]
      const next = { ...state, roster, auditLogs }
      persistState(next)
      return { roster, auditLogs }
    })
    return { ok: true }
  },

  releaseRosterHold: (id) => {
    const s = get()
    const target = s.roster.find((r) => r.id === id)
    if (!target) return { ok: false, error: 'Roster entry not found.' }
    const now = new Date().toISOString()
    set((state) => {
      const roster = state.roster.map((r) =>
        r.id === id ? { ...r, maintenanceHold: false, status: 'completed' as const, updatedAt: now } : r
      )
      const vehicles = state.vehicles.map((v) =>
        v.id === target.vehicleId ? { ...v, status: 'available' as const } : v
      )
      const auditLogs = [
        makeAudit(state.activeRole, target.branchId, 'roster', 'HOLD_RELEASED', target.refCode, `Cleared maintenance hold on ${target.refCode}.`),
        ...state.auditLogs,
      ]
      const next = { ...state, roster, vehicles, auditLogs }
      persistState(next)
      return { roster, vehicles, auditLogs }
    })
    get().pushToast({ title: 'Maintenance hold cleared', description: target.refCode, type: 'success' })
    return { ok: true }
  },

  archiveRoster: (id, restore = false) =>
    get().updateRoster(id, { status: restore ? 'scheduled' : 'archived' }),

  // --- Module 04: Work Records ---
  createWorkRecord: (input) => {
    const s = get()
    const booking = s.bookings.find((b) => b.id === input.bookingId)
    if (!booking) return { ok: false, error: 'Linked booking not found.' }
    const existing = s.workRecords.find(
      (w) => w.bookingId === input.bookingId && w.status !== 'archived'
    )
    if (existing) {
      return { ok: false, error: `A work record (${existing.refCode}) already exists for ${booking.refCode}.` }
    }
    const now = new Date().toISOString()
    const record: ServiceWorkRecord = {
      ...input,
      id: makeId('wrk'),
      refCode: nextRef(s.settings.numberingPrefix.workRecord, s.workRecords.length, 500),
      status: 'pending_review',
      createdAt: now,
      updatedAt: now,
    }
    set((state) => {
      const workRecords = [record, ...state.workRecords]
      const bookings = state.bookings.map((b) =>
        b.id === booking.id ? { ...b, status: 'completed' as const, updatedAt: now } : b
      )
      const roster = state.roster.map((r) =>
        r.bookingId === booking.id && (r.status === 'scheduled' || r.status === 'in_service')
          ? { ...r, status: 'completed' as const, updatedAt: now }
          : r
      )
      const sites = state.sites.map((st) =>
        st.id === booking.siteId
          ? { ...st, lastServiceDate: input.actualEnd.slice(0, 10), updatedAt: now }
          : st
      )
      const notifications: NotificationItem[] =
        input.exceptionStatus !== 'none'
          ? [
              {
                id: makeId('ntf'),
                title: `Work Record Exception (${record.refCode})`,
                detail: `${booking.refCode} flagged as ${input.exceptionStatus.replace(/_/g, ' ')}.`,
                severity: 'warning',
                branchId: record.branchId,
                linkTo: '/work-records',
                createdAt: now,
                read: false,
              },
              ...state.notifications,
            ]
          : state.notifications
      const auditLogs = [
        makeAudit(state.activeRole, record.branchId, 'workRecords', 'LOGGED', record.refCode, `Logged completion record for ${booking.refCode}.`),
        ...state.auditLogs,
      ]
      const next = { ...state, workRecords, bookings, roster, sites, notifications, auditLogs }
      persistState(next)
      return { workRecords, bookings, roster, sites, notifications, auditLogs }
    })
    get().pushToast({ title: 'Service work record logged', description: `${record.refCode} queued for review.`, type: 'success' })
    return { ok: true, data: record }
  },

  updateWorkRecord: (id, patch) => {
    const now = new Date().toISOString()
    set((state) => {
      const target = state.workRecords.find((w) => w.id === id)
      if (!target) return state
      const workRecords = state.workRecords.map((w) => (w.id === id ? { ...w, ...patch, updatedAt: now } : w))
      const auditLogs = [
        makeAudit(state.activeRole, target.branchId, 'workRecords', 'UPDATED', target.refCode, `Updated work record ${target.refCode}.`),
        ...state.auditLogs,
      ]
      const next = { ...state, workRecords, auditLogs }
      persistState(next)
      return { workRecords, auditLogs }
    })
    return { ok: true }
  },

  reviewWorkRecord: (id, decision, note) => {
    const s = get()
    const target = s.workRecords.find((w) => w.id === id)
    if (!target) return { ok: false, error: 'Work record not found.' }
    const now = new Date().toISOString()
    set((state) => {
      const workRecords = state.workRecords.map((w) =>
        w.id === id
          ? {
              ...w,
              status: decision,
              reviewedByRole: state.activeRole,
              reviewedAt: now,
              reviewNote: note,
              updatedAt: now,
            }
          : w
      )
      const auditLogs = [
        makeAudit(
          state.activeRole,
          target.branchId,
          'workRecords',
          decision.toUpperCase(),
          target.refCode,
          `Supervisor decision "${decision}" on ${target.refCode}: ${note || 'No note'}`
        ),
        ...state.auditLogs,
      ]
      const next = { ...state, workRecords, auditLogs }
      persistState(next)
      return { workRecords, auditLogs }
    })
    get().pushToast({
      title: `Work record ${decision}`,
      description: target.refCode,
      type: decision === 'reviewed' ? 'success' : 'warning',
    })
    return { ok: true }
  },

  archiveWorkRecord: (id, restore = false) =>
    get().updateWorkRecord(id, { status: restore ? 'pending_review' : 'archived' }),

  // --- Module 05: Disposal Documentation ---
  createDisposalRecord: (input) => {
    const s = get()
    const work = s.workRecords.find((w) => w.id === input.workRecordId)
    if (!work) return { ok: false, error: 'Linked work record not found.' }
    if (input.receiptReference.trim()) {
      const dup = s.disposals.find(
        (d) =>
          d.receiptReference.trim().toLowerCase() === input.receiptReference.trim().toLowerCase() &&
          d.reviewStatus !== 'archived'
      )
      if (dup) {
        return { ok: false, error: `Receipt reference "${input.receiptReference}" is already attached to ${dup.refCode}.` }
      }
    }
    const now = new Date().toISOString()
    const record: DisposalRecord = {
      ...input,
      id: makeId('dsp'),
      refCode: nextRef(s.settings.numberingPrefix.disposal, s.disposals.length, 700),
      createdAt: now,
      updatedAt: now,
    }
    set((state) => {
      const disposals = [record, ...state.disposals]
      const auditLogs = [
        makeAudit(
          state.activeRole,
          record.branchId,
          'disposal',
          'CREATED',
          record.refCode,
          `Linked disposal reference "${record.receiptReference || 'PENDING'}" to ${work.refCode}.`
        ),
        ...state.auditLogs,
      ]
      const next = { ...state, disposals, auditLogs }
      persistState(next)
      return { disposals, auditLogs }
    })
    get().pushToast({ title: 'Disposal record saved', description: record.refCode, type: 'success' })
    return { ok: true, data: record }
  },

  updateDisposalRecord: (id, patch) => {
    const now = new Date().toISOString()
    set((state) => {
      const target = state.disposals.find((d) => d.id === id)
      if (!target) return state
      const disposals = state.disposals.map((d) => (d.id === id ? { ...d, ...patch, updatedAt: now } : d))
      const auditLogs = [
        makeAudit(state.activeRole, target.branchId, 'disposal', 'UPDATED', target.refCode, `Updated disposal record ${target.refCode}.`),
        ...state.auditLogs,
      ]
      const next = { ...state, disposals, auditLogs }
      persistState(next)
      return { disposals, auditLogs }
    })
    return { ok: true }
  },

  reviewDisposalRecord: (id, decision, note) => {
    const s = get()
    const target = s.disposals.find((d) => d.id === id)
    if (!target) return { ok: false, error: 'Disposal record not found.' }
    const now = new Date().toISOString()
    set((state) => {
      const disposals = state.disposals.map((d) =>
        d.id === id
          ? {
              ...d,
              reviewStatus: decision,
              reviewNote: note,
              reviewedByRole: state.activeRole,
              reviewedAt: now,
              updatedAt: now,
            }
          : d
      )
      const auditLogs = [
        makeAudit(
          state.activeRole,
          target.branchId,
          'disposal',
          decision.toUpperCase(),
          target.refCode,
          `Disposal review "${decision}" on ${target.refCode}.`
        ),
        ...state.auditLogs,
      ]
      const next = { ...state, disposals, auditLogs }
      persistState(next)
      return { disposals, auditLogs }
    })
    get().pushToast({
      title: `Disposal record marked ${decision.replace('_', ' ')}`,
      description: target.refCode,
      type: decision === 'reviewed' ? 'success' : 'warning',
    })
    return { ok: true }
  },

  archiveDisposalRecord: (id, restore = false) =>
    get().updateDisposalRecord(id, { reviewStatus: restore ? 'pending_review' : 'archived' }),

  // --- Module 06: Invoices ---
  generateInvoiceFromWorkRecord: ({
    workRecordId,
    extras = [],
    discountAmount = 0,
    depositApplied = 0,
    taxRatePercent,
    notes = '',
  }) => {
    const s = get()
    const work = s.workRecords.find((w) => w.id === workRecordId)
    if (!work) return { ok: false, error: 'Service work record not found.' }
    const booking = s.bookings.find((b) => b.id === work.bookingId)
    if (!booking) return { ok: false, error: 'Linked booking not found.' }
    const site = s.sites.find((st) => st.id === booking.siteId)
    if (!site) return { ok: false, error: 'Linked site not found.' }

    const dup = s.invoices.find(
      (i) => i.workRecordId === workRecordId && i.status !== 'void_reversed' && i.status !== 'archived'
    )
    if (dup) {
      return { ok: false, error: `Active invoice ${dup.refCode} already exists for ${work.refCode}.` }
    }

    const ratePercent = taxRatePercent ?? booking.taxRatePercent ?? s.settings.defaultTaxRatePercent
    const totals = calculateInvoiceTotals({
      agreedRate: booking.unitRate,
      billedQuantity: work.enteredQuantity,
      extras,
      discountAmount,
      depositApplied,
      taxRatePercent: ratePercent,
      paidAmount: 0,
    })

    const now = new Date().toISOString()
    const due = new Date()
    due.setDate(due.getDate() + s.settings.invoiceDueDays)

    const invoice: InvoiceRecord = {
      id: makeId('inv'),
      refCode: nextRef(s.settings.numberingPrefix.invoice, s.invoices.length, 9000),
      branchId: booking.branchId,
      workRecordId: work.id,
      bookingId: booking.id,
      siteId: site.id,
      customerName: site.customerName,
      siteLabel: site.siteLabel,
      issueDate: now.slice(0, 10),
      dueDate: due.toISOString().slice(0, 10),
      agreedRate: booking.unitRate,
      billedQuantity: work.enteredQuantity,
      chargeBasis: booking.chargeBasis,
      baseAmount: totals.baseAmount,
      extras,
      extrasTotal: totals.extrasTotal,
      discountAmount,
      depositApplied,
      taxLabel: s.settings.defaultTaxLabel,
      taxRatePercent: ratePercent,
      taxAmount: totals.taxAmount,
      totalAmount: totals.totalAmount,
      paidAmount: 0,
      balanceAmount: totals.balanceAmount,
      payments: [],
      status: 'posted',
      notes: notes || `Generated from ${work.refCode} / ${booking.refCode} (DEMO DOCUMENT).`,
      createdAt: now,
      updatedAt: now,
    }

    set((state) => {
      const invoices = [invoice, ...state.invoices]
      const auditLogs = [
        makeAudit(
          state.activeRole,
          invoice.branchId,
          'invoices',
          'GENERATED',
          invoice.refCode,
          `Issued demo invoice ${invoice.refCode} for ${invoice.customerName} (${invoice.totalAmount.toLocaleString('en-IN')}).`
        ),
        ...state.auditLogs,
      ]
      const next = { ...state, invoices, auditLogs }
      persistState(next)
      return { invoices, auditLogs }
    })
    get().pushToast({ title: 'Demo invoice generated', description: invoice.refCode, type: 'success' })
    return { ok: true, data: invoice }
  },

  updateInvoice: (id, patch) => {
    const now = new Date().toISOString()
    set((state) => {
      const target = state.invoices.find((i) => i.id === id)
      if (!target) return state
      const invoices = state.invoices.map((i) => (i.id === id ? { ...i, ...patch, updatedAt: now } : i))
      const auditLogs = [
        makeAudit(state.activeRole, target.branchId, 'invoices', 'UPDATED', target.refCode, `Updated invoice ${target.refCode}.`),
        ...state.auditLogs,
      ]
      const next = { ...state, invoices, auditLogs }
      persistState(next)
      return { invoices, auditLogs }
    })
    return { ok: true }
  },

  postInvoice: (id) => get().updateInvoice(id, { status: 'posted' }),

  recordPayment: (id, payment) => {
    const s = get()
    const target = s.invoices.find((i) => i.id === id)
    if (!target) return { ok: false, error: 'Invoice not found.' }
    if (target.status === 'void_reversed') {
      return { ok: false, error: 'Cannot record payment against a void/reversed invoice.' }
    }
    if (payment.amount <= 0) {
      return { ok: false, error: 'Payment amount must be greater than zero.' }
    }
    if (payment.amount > target.balanceAmount + 0.01) {
      return { ok: false, error: `Payment exceeds remaining balance (${target.balanceAmount.toFixed(2)}).` }
    }
    const newPayment: InvoicePayment = { ...payment, id: makeId('pay') }
    const paidAmount = roundMoney(target.paidAmount + payment.amount)
    const balanceAmount = roundMoney(Math.max(0, target.totalAmount - paidAmount - target.depositApplied))
    const status: InvoiceRecord['status'] = balanceAmount <= 0 ? 'paid' : 'partially_paid'
    const now = new Date().toISOString()

    set((state) => {
      const invoices = state.invoices.map((i) =>
        i.id === id
          ? {
              ...i,
              payments: [...i.payments, newPayment],
              paidAmount,
              balanceAmount,
              lastPaymentLabel: payment.method,
              status,
              updatedAt: now,
            }
          : i
      )
      const auditLogs = [
        makeAudit(
          state.activeRole,
          target.branchId,
          'invoices',
          'PAYMENT',
          target.refCode,
          `Recorded ${payment.method} payment of ${payment.amount.toFixed(2)} on ${target.refCode}.`
        ),
        ...state.auditLogs,
      ]
      const next = { ...state, invoices, auditLogs }
      persistState(next)
      return { invoices, auditLogs }
    })
    get().pushToast({
      title: status === 'paid' ? 'Invoice paid in full (demo)' : 'Partial payment recorded (demo)',
      description: `${target.refCode} · ${payment.reference}`,
      type: 'success',
    })
    return { ok: true }
  },

  reverseInvoice: (id, reason) => {
    const s = get()
    const target = s.invoices.find((i) => i.id === id)
    if (!target) return { ok: false, error: 'Invoice not found.' }
    if (!reason.trim()) return { ok: false, error: 'A reversal reason is required for the audit log.' }
    const now = new Date().toISOString()
    set((state) => {
      const invoices = state.invoices.map((i) =>
        i.id === id
          ? { ...i, status: 'void_reversed' as const, reversalReason: reason, reversedAt: now, updatedAt: now }
          : i
      )
      const auditLogs = [
        makeAudit(state.activeRole, target.branchId, 'invoices', 'REVERSED', target.refCode, `Reversed invoice ${target.refCode}: ${reason}`),
        ...state.auditLogs,
      ]
      const next = { ...state, invoices, auditLogs }
      persistState(next)
      return { invoices, auditLogs }
    })
    get().pushToast({ title: 'Invoice voided / reversed', description: target.refCode, type: 'warning' })
    return { ok: true }
  },

  archiveInvoice: (id, restore = false) =>
    get().updateInvoice(id, { status: restore ? 'posted' : 'archived' }),

  // --- Communications ---
  createCommunication: (input) => {
    const s = get()
    const now = new Date().toISOString()
    const msg: CommunicationMessage = {
      ...input,
      id: makeId('msg'),
      refCode: nextRef(s.settings.numberingPrefix.comm, s.communications.length, 100),
      createdAt: now,
      updatedAt: now,
    }
    set((state) => {
      const communications = [msg, ...state.communications]
      const auditLogs = [
        makeAudit(state.activeRole, msg.branchId, 'communications', 'DRAFT_CREATED', msg.refCode, `Created ${msg.channel} draft for ${msg.recipientAlias}.`),
        ...state.auditLogs,
      ]
      const next = { ...state, communications, auditLogs }
      persistState(next)
      return { communications, auditLogs }
    })
    get().pushToast({ title: 'Draft saved locally', description: `${msg.refCode} (no external message sent)`, type: 'success' })
    return { ok: true, data: msg }
  },

  updateCommunication: (id, patch) => {
    const now = new Date().toISOString()
    set((state) => {
      const communications = state.communications.map((m) => (m.id === id ? { ...m, ...patch, updatedAt: now } : m))
      const next = { ...state, communications }
      persistState(next)
      return { communications }
    })
    return { ok: true }
  },

  archiveCommunication: (id, restore = false) =>
    get().updateCommunication(id, { status: restore ? 'draft' : 'archived' }),

  // --- Settings & Master Data ---
  updateSettings: (patch) => {
    set((state) => {
      const settings = { ...state.settings, ...patch }
      const next = { ...state, settings }
      persistState(next)
      return { settings }
    })
    get().pushToast({ title: 'Settings saved locally', type: 'success' })
  },

  upsertBranch: (branch) => {
    set((state) => {
      const exists = state.branches.some((b) => b.id === branch.id)
      const branches = exists
        ? state.branches.map((b) => (b.id === branch.id ? branch : b))
        : [...state.branches, branch]
      const next = { ...state, branches }
      persistState(next)
      return { branches }
    })
    get().pushToast({ title: 'Branch saved', description: branch.name, type: 'success' })
  },

  upsertRateCard: (rateCard) => {
    set((state) => {
      const exists = state.rateCards.some((r) => r.id === rateCard.id)
      const rateCards = exists
        ? state.rateCards.map((r) => (r.id === rateCard.id ? rateCard : r))
        : [...state.rateCards, rateCard]
      const next = { ...state, rateCards }
      persistState(next)
      return { rateCards }
    })
    get().pushToast({ title: 'Rate card updated', description: rateCard.serviceCategory, type: 'success' })
  },

  bulkImportSites: (incoming) => {
    const s = get()
    const now = new Date().toISOString()
    const created: ServiceSite[] = []
    let counter = s.sites.length
    for (const row of incoming) {
      const exists = [...s.sites, ...created].some(
        (x) =>
          x.customerName.toLowerCase() === row.customerName.toLowerCase() &&
          x.siteLabel.toLowerCase() === row.siteLabel.toLowerCase() &&
          x.status !== 'archived'
      )
      if (exists) continue
      counter += 1
      created.push({
        ...row,
        id: makeId('site'),
        refCode: `${s.settings.numberingPrefix.site}-${1000 + counter}`,
        createdAt: now,
        updatedAt: now,
      })
    }
    set((state) => {
      const sites = [...created, ...state.sites]
      const auditLogs = [
        makeAudit(state.activeRole, state.activeBranchId === 'all' ? state.branches[0]?.id ?? 'br-chn' : state.activeBranchId, 'settings', 'CSV_IMPORT', 'SITES', `Imported ${created.length} service sites via CSV.`),
        ...state.auditLogs,
      ]
      const next = { ...state, sites, auditLogs }
      persistState(next)
      return { sites, auditLogs }
    })
    get().pushToast({ title: `Imported ${created.length} service sites`, type: 'success' })
    return { ok: true, data: { added: created.length } }
  },

  // --- Backup / Restore / Reset ---
  getSnapshot: () => {
    const s = get()
    return {
      schemaVersion: s.schemaVersion,
      exportedAt: new Date().toISOString(),
      branches: s.branches,
      sites: s.sites,
      bookings: s.bookings,
      vehicles: s.vehicles,
      crew: s.crew,
      roster: s.roster,
      workRecords: s.workRecords,
      disposals: s.disposals,
      invoices: s.invoices,
      rateCards: s.rateCards,
      communications: s.communications,
      auditLogs: s.auditLogs,
      notifications: s.notifications,
      settings: s.settings,
    }
  },

  restoreFromBackup: (raw) => {
    const check = repository.validateSnapshot(raw)
    if (!check.valid) {
      return { ok: false, error: check.error }
    }
    repository.save(check.data)
    set({ ...check.data, activeBranchId: 'all' })
    get().pushToast({ title: 'Backup restored successfully', description: 'All local records verified.', type: 'success' })
    return { ok: true }
  },

  resetDemoData: () => {
    const fresh = repository.reset()
    set({ ...fresh, activeBranchId: 'all', activeRole: 'super_admin' })
    get().pushToast({ title: 'Demo data reset', description: 'Restored initial fictional dataset.', type: 'info' })
  },
}))
