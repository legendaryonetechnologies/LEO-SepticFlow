import type {
  AppDataSnapshot,
  BookingEstimate,
  DisposalRecord,
  InvoiceExtraCharge,
  InvoiceRecord,
  ServiceWorkRecord,
  Vehicle,
  VehicleRosterEntry,
} from './types'
import { roundMoney } from '@/utils/format'

export interface QuoteTotals {
  subtotal: number
  taxableBase: number
  taxAmount: number
  totalAmount: number
}

export function calculateQuoteTotals(
  quantity: number,
  unitRate: number,
  lineItems: { quantity: number; rate: number }[] = [],
  discountAmount = 0,
  taxRatePercent = 18
): QuoteTotals {
  const base =
    lineItems.length > 0
      ? lineItems.reduce((sum, li) => sum + li.quantity * li.rate, 0)
      : quantity * unitRate
  const subtotal = roundMoney(Math.max(0, base))
  const safeDiscount = roundMoney(Math.min(Math.max(0, discountAmount), subtotal))
  const taxableBase = roundMoney(subtotal - safeDiscount)
  const taxAmount = roundMoney((taxableBase * Math.max(0, taxRatePercent)) / 100)
  const totalAmount = roundMoney(taxableBase + taxAmount)
  return { subtotal, taxableBase, taxAmount, totalAmount }
}

export interface InvoiceTotals {
  baseAmount: number
  extrasTotal: number
  taxableBase: number
  taxAmount: number
  totalAmount: number
  balanceAmount: number
}

export function calculateInvoiceTotals(params: {
  agreedRate: number
  billedQuantity: number
  extras: InvoiceExtraCharge[]
  discountAmount: number
  depositApplied: number
  taxRatePercent: number
  paidAmount: number
}): InvoiceTotals {
  const baseAmount = roundMoney(Math.max(0, params.agreedRate * params.billedQuantity))
  const extrasTotal = roundMoney(
    params.extras.reduce((sum, e) => sum + Math.max(0, e.amount), 0)
  )
  const gross = roundMoney(baseAmount + extrasTotal)
  const safeDiscount = roundMoney(Math.min(Math.max(0, params.discountAmount), gross))
  const taxableBase = roundMoney(gross - safeDiscount)
  const taxAmount = roundMoney((taxableBase * Math.max(0, params.taxRatePercent)) / 100)
  const totalAmount = roundMoney(taxableBase + taxAmount)
  const appliedCredits = roundMoney(Math.max(0, params.paidAmount) + Math.max(0, params.depositApplied))
  const balanceAmount = roundMoney(Math.max(0, totalAmount - appliedCredits))
  return { baseAmount, extrasTotal, taxableBase, taxAmount, totalAmount, balanceAmount }
}

export function intervalsOverlap(
  aStartIso: string,
  aEndIso: string,
  bStartIso: string,
  bEndIso: string
): boolean {
  const aStart = new Date(aStartIso).getTime()
  const aEnd = new Date(aEndIso).getTime()
  const bStart = new Date(bStartIso).getTime()
  const bEnd = new Date(bEndIso).getTime()
  if (
    Number.isNaN(aStart) ||
    Number.isNaN(aEnd) ||
    Number.isNaN(bStart) ||
    Number.isNaN(bEnd)
  ) {
    return false
  }
  return aStart < bEnd && bStart < aEnd
}

export interface RosterConflict {
  conflictingEntry: VehicleRosterEntry
  reason: string
}

export function findVehicleConflicts(
  roster: VehicleRosterEntry[],
  candidate: {
    id?: string
    vehicleId: string
    startTime: string
    endTime: string
    crewNames: string[]
  }
): RosterConflict[] {
  const conflicts: RosterConflict[] = []
  for (const entry of roster) {
    if (entry.id === candidate.id) continue
    if (entry.status === 'cancelled' || entry.status === 'archived') continue
    if (!intervalsOverlap(entry.startTime, entry.endTime, candidate.startTime, candidate.endTime)) {
      continue
    }
    if (entry.vehicleId === candidate.vehicleId) {
      conflicts.push({
        conflictingEntry: entry,
        reason: entry.maintenanceHold
          ? `Vehicle is on maintenance hold (${entry.refCode})`
          : `Vehicle already scheduled on ${entry.refCode}`,
      })
      continue
    }
    const sharedCrew = entry.crewNames.filter((name) => candidate.crewNames.includes(name))
    if (sharedCrew.length > 0) {
      conflicts.push({
        conflictingEntry: entry,
        reason: `Crew conflict (${sharedCrew.join(', ')}) already assigned on ${entry.refCode}`,
      })
    }
  }
  return conflicts
}

export function calculateHoursBetween(startIso: string, endIso: string): number {
  const start = new Date(startIso).getTime()
  const end = new Date(endIso).getTime()
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 0
  return roundMoney((end - start) / (1000 * 60 * 60))
}

export function isInvoiceOverdue(invoice: InvoiceRecord, nowIso = new Date().toISOString()): boolean {
  if (
    invoice.status === 'paid' ||
    invoice.status === 'void_reversed' ||
    invoice.status === 'archived' ||
    invoice.status === 'draft'
  ) {
    return false
  }
  return invoice.balanceAmount > 0 && new Date(invoice.dueDate).getTime() < new Date(nowIso).getTime()
}

export interface DashboardMetrics {
  totalBookings: number
  activeBookings: number
  pendingQuotes: number
  availableVehicles: number
  totalVehicles: number
  maintenanceHoldVehicles: number
  completedVisits: number
  pendingWorkReviews: number
  disposalLinked: number
  disposalExpected: number
  disposalMissing: number
  disposalCompletenessPct: number
  unpaidInvoicesCount: number
  unpaidInvoicesTotal: number
  overdueInvoicesCount: number
  exceptionsCount: number
  totalBilledRevenue: number
  totalCollectedRevenue: number
  avgTurnaroundHours: number
}

export function computeDashboardMetrics(
  snapshot: Pick<
    AppDataSnapshot,
    'bookings' | 'vehicles' | 'roster' | 'workRecords' | 'disposals' | 'invoices'
  >,
  branchId: string
): DashboardMetrics {
  const inBranch = <T extends { branchId: string }>(items: T[]) =>
    branchId === 'all' ? items : items.filter((item) => item.branchId === branchId)

  const bookings = inBranch(snapshot.bookings).filter((b) => b.status !== 'archived')
  const vehicles = inBranch(snapshot.vehicles).filter((v) => v.status !== 'inactive')
  const workRecords = inBranch(snapshot.workRecords).filter((w) => w.status !== 'archived')
  const disposals = inBranch(snapshot.disposals).filter((d) => d.reviewStatus !== 'archived')
  const invoices = inBranch(snapshot.invoices).filter(
    (i) => i.status !== 'archived' && i.status !== 'void_reversed'
  )

  const activeBookings = bookings.filter((b) =>
    ['confirmed', 'allocated', 'in_progress', 'quote_approved'].includes(b.status)
  ).length
  const pendingQuotes = bookings.filter((b) => b.quoteApproval === 'pending').length

  const maintenanceHoldVehicles = vehicles.filter((v) => v.status === 'maintenance_hold').length
  const availableVehicles = vehicles.filter((v) => v.status === 'available').length

  const completedVisits = workRecords.length
  const pendingWorkReviews = workRecords.filter(
    (w) => w.status === 'pending_review' || w.status === 'recorded' || w.status === 'reopened'
  ).length

  const disposalExpected = completedVisits
  const disposalLinked = disposals.filter(
    (d) => d.reviewStatus !== 'missing' && d.receiptReference.trim().length > 0
  ).length
  const disposalMissing = Math.max(
    0,
    workRecords.filter(
      (w) =>
        !disposals.some(
          (d) =>
            d.workRecordId === w.id &&
            d.reviewStatus !== 'missing' &&
            d.receiptReference.trim().length > 0
        )
    ).length
  )
  const disposalCompletenessPct =
    disposalExpected > 0 ? Math.round((disposalLinked / disposalExpected) * 100) : 100

  const unpaidInvoices = invoices.filter((i) => i.balanceAmount > 0 && i.status !== 'draft')
  const unpaidInvoicesCount = unpaidInvoices.length
  const unpaidInvoicesTotal = roundMoney(
    unpaidInvoices.reduce((sum, i) => sum + i.balanceAmount, 0)
  )
  const overdueInvoicesCount = unpaidInvoices.filter((i) => isInvoiceOverdue(i)).length

  const workExceptions = workRecords.filter((w) => w.exceptionStatus !== 'none').length
  const disposalDiscrepancies = disposals.filter((d) => d.reviewStatus === 'discrepancy').length
  const exceptionsCount = workExceptions + disposalDiscrepancies + disposalMissing

  const totalBilledRevenue = roundMoney(invoices.reduce((sum, i) => sum + i.totalAmount, 0))
  const totalCollectedRevenue = roundMoney(
    invoices.reduce((sum, i) => sum + i.paidAmount + i.depositApplied, 0)
  )

  const turnaroundList = workRecords
    .map((w) => calculateHoursBetween(w.actualStart, w.actualEnd))
    .filter((h) => h > 0)
  const avgTurnaroundHours =
    turnaroundList.length > 0
      ? roundMoney(turnaroundList.reduce((sum, h) => sum + h, 0) / turnaroundList.length)
      : 0

  return {
    totalBookings: bookings.length,
    activeBookings,
    pendingQuotes,
    availableVehicles,
    totalVehicles: vehicles.length,
    maintenanceHoldVehicles,
    completedVisits,
    pendingWorkReviews,
    disposalLinked,
    disposalExpected,
    disposalMissing,
    disposalCompletenessPct,
    unpaidInvoicesCount,
    unpaidInvoicesTotal,
    overdueInvoicesCount,
    exceptionsCount,
    totalBilledRevenue,
    totalCollectedRevenue,
    avgTurnaroundHours,
  }
}

export function getBookingById(bookings: BookingEstimate[], id?: string) {
  return id ? bookings.find((b) => b.id === id) : undefined
}

export function getWorkRecordByBookingId(records: ServiceWorkRecord[], bookingId: string) {
  return records.find((w) => w.bookingId === bookingId && w.status !== 'archived')
}

export function getDisposalByWorkRecordId(disposals: DisposalRecord[], workRecordId: string) {
  return disposals.find((d) => d.workRecordId === workRecordId && d.reviewStatus !== 'archived')
}

export function getVehicleById(vehicles: Vehicle[], id?: string) {
  return id ? vehicles.find((v) => v.id === id) : undefined
}
