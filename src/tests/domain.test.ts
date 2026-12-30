import { describe, expect, it } from 'vitest'
import {
  calculateHoursBetween,
  calculateInvoiceTotals,
  calculateQuoteTotals,
  computeDashboardMetrics,
  findVehicleConflicts,
  intervalsOverlap,
} from '@/domain/calculations'
import { createSeedData } from '@/data/seed'
import { LocalStorageRepository } from '@/data/repository'
import { hasPermission } from '@/domain/constants'

describe('LEO SepticFlow domain calculations', () => {
  it('computes quote totals with discount and GST rounding safely', () => {
    const totals = calculateQuoteTotals(2, 4500, [], 500, 18)
    expect(totals.subtotal).toBe(9000)
    expect(totals.taxableBase).toBe(8500)
    expect(totals.taxAmount).toBe(1530)
    expect(totals.totalAmount).toBe(10030)
  })

  it('computes invoice totals with extras, deposit, and partial payment', () => {
    const totals = calculateInvoiceTotals({
      agreedRate: 4500,
      billedQuantity: 2,
      extras: [{ id: 'e1', label: 'Hose Demo', amount: 400 }],
      discountAmount: 500,
      depositApplied: 1000,
      taxRatePercent: 18,
      paidAmount: 4000,
    })
    expect(totals.baseAmount).toBe(9000)
    expect(totals.extrasTotal).toBe(400)
    expect(totals.taxableBase).toBe(8900)
    expect(totals.taxAmount).toBe(1602)
    expect(totals.totalAmount).toBe(10502)
    expect(totals.balanceAmount).toBe(5502)
  })

  it('detects overlapping vehicle and crew roster conflicts', () => {
    const seed = createSeedData()
    expect(
      intervalsOverlap(
        '2026-12-30T13:00:00.000Z',
        '2026-12-30T16:00:00.000Z',
        '2026-12-30T14:00:00.000Z',
        '2026-12-30T17:00:00.000Z'
      )
    ).toBe(true)

    const conflicts = findVehicleConflicts(seed.roster, {
      vehicleId: 'veh-01',
      startTime: '2026-12-30T14:00:00.000Z',
      endTime: '2026-12-30T17:00:00.000Z',
      crewNames: ['New Crew'],
    })
    expect(conflicts.length).toBeGreaterThan(0)
  })

  it('calculates hours between timestamps accurately', () => {
    expect(calculateHoursBetween('2026-12-30T08:00:00.000Z', '2026-12-30T10:30:00.000Z')).toBe(2.5)
    expect(calculateHoursBetween('2026-12-30T10:30:00.000Z', '2026-12-30T08:00:00.000Z')).toBe(0)
  })

  it('computes dynamic dashboard metrics from seed dataset', () => {
    const seed = createSeedData()
    const metrics = computeDashboardMetrics(seed, 'all')
    expect(metrics.totalBookings).toBe(seed.bookings.length)
    expect(metrics.completedVisits).toBe(seed.workRecords.length)
    expect(metrics.disposalMissing).toBeGreaterThanOrEqual(1)
    expect(metrics.unpaidInvoicesCount).toBeGreaterThanOrEqual(1)
  })
})

describe('Repository backup integrity & RBAC matrix', () => {
  it('validates good backup snapshots and rejects broken site links', () => {
    const repo = new LocalStorageRepository()
    const seed = createSeedData()
    expect(repo.validateSnapshot(seed).valid).toBe(true)

    const broken = {
      ...seed,
      sites: [{ ...seed.sites[0], branchId: 'non-existent-branch' }],
    }
    const res = repo.validateSnapshot(broken)
    expect(res.valid).toBe(false)
  })

  it('enforces demo role permissions matrix', () => {
    expect(hasPermission('super_admin', 'settings', 'configure')).toBe(true)
    expect(hasPermission('field_staff_demo', 'invoices', 'create')).toBe(false)
    expect(hasPermission('accounts', 'invoices', 'approve')).toBe(true)
    expect(hasPermission('employee', 'bookings', 'create')).toBe(false)
  })
})
