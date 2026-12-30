import type { AppDataSnapshot } from '@/domain/types'
import { SCHEMA_VERSION } from '@/domain/types'
import { createSeedData, DEFAULT_SETTINGS } from './seed'

export const STORAGE_KEY = 'leo_septicflow_state_v1'

/**
 * Repository interface designed so a future authorized production backend
 * (REST / GraphQL / database adapter) can replace the LocalStorage adapter
 * without rewriting UI components or domain business logic.
 *
 * NOTE: This frontend-only demo does NOT implement production security,
 * server authentication, or remote synchronization.
 */
export interface SepticFlowRepository {
  load(): AppDataSnapshot
  save(snapshot: AppDataSnapshot): void
  reset(): AppDataSnapshot
  validateSnapshot(raw: unknown): { valid: true; data: AppDataSnapshot } | { valid: false; error: string }
}

const REQUIRED_KEYS: (keyof AppDataSnapshot)[] = [
  'branches',
  'sites',
  'bookings',
  'vehicles',
  'crew',
  'roster',
  'workRecords',
  'disposals',
  'invoices',
  'settings',
]

export class LocalStorageRepository implements SepticFlowRepository {
  load(): AppDataSnapshot {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (!raw) {
        const seeded = createSeedData()
        this.save(seeded)
        return seeded
      }
      const parsed = JSON.parse(raw)
      const check = this.validateSnapshot(parsed)
      if (!check.valid) {
        console.warn('LEO SepticFlow: stored data invalid, falling back safely to seed:', check.error)
        return createSeedData()
      }
      return check.data
    } catch (err) {
      console.warn('LEO SepticFlow: failed to read localStorage:', err)
      return createSeedData()
    }
  }

  save(snapshot: AppDataSnapshot): void {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          ...snapshot,
          schemaVersion: SCHEMA_VERSION,
          exportedAt: new Date().toISOString(),
        })
      )
    } catch (err) {
      console.error('LEO SepticFlow: failed to persist to localStorage:', err)
    }
  }

  reset(): AppDataSnapshot {
    const fresh = createSeedData()
    this.save(fresh)
    return fresh
  }

  validateSnapshot(
    raw: unknown
  ): { valid: true; data: AppDataSnapshot } | { valid: false; error: string } {
    if (!raw || typeof raw !== 'object') {
      return { valid: false, error: 'Backup file must be a JSON object.' }
    }
    const obj = raw as Record<string, unknown>
    for (const key of REQUIRED_KEYS) {
      if (!(key in obj)) {
        return { valid: false, error: `Missing required section: "${key}".` }
      }
      if (key !== 'settings' && !Array.isArray(obj[key])) {
        return { valid: false, error: `Section "${key}" must be an array.` }
      }
    }

    const branches = obj.branches as { id?: string }[]
    const sites = obj.sites as { id?: string; branchId?: string }[]
    const bookings = obj.bookings as { id?: string; siteId?: string }[]

    const branchIds = new Set(branches.map((b) => b.id).filter(Boolean))
    if (branchIds.size === 0) {
      return { valid: false, error: 'At least one branch record is required.' }
    }

    for (const site of sites) {
      if (!site.id || !site.branchId || !branchIds.has(site.branchId)) {
        return {
          valid: false,
          error: `Service site integrity check failed (invalid branch link on site ${site.id ?? 'unknown'}).`,
        }
      }
    }

    const siteIds = new Set(sites.map((s) => s.id).filter(Boolean))
    for (const bkg of bookings) {
      if (!bkg.id || !bkg.siteId || !siteIds.has(bkg.siteId)) {
        return {
          valid: false,
          error: `Booking integrity check failed (missing site link on booking ${bkg.id ?? 'unknown'}).`,
        }
      }
    }

    const settings = {
      ...DEFAULT_SETTINGS,
      ...(typeof obj.settings === 'object' && obj.settings ? (obj.settings as object) : {}),
    }

    return {
      valid: true,
      data: {
        schemaVersion: SCHEMA_VERSION,
        exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
        branches: obj.branches as AppDataSnapshot['branches'],
        sites: obj.sites as AppDataSnapshot['sites'],
        bookings: obj.bookings as AppDataSnapshot['bookings'],
        vehicles: obj.vehicles as AppDataSnapshot['vehicles'],
        crew: obj.crew as AppDataSnapshot['crew'],
        roster: obj.roster as AppDataSnapshot['roster'],
        workRecords: obj.workRecords as AppDataSnapshot['workRecords'],
        disposals: obj.disposals as AppDataSnapshot['disposals'],
        invoices: obj.invoices as AppDataSnapshot['invoices'],
        rateCards: Array.isArray(obj.rateCards) ? (obj.rateCards as AppDataSnapshot['rateCards']) : createSeedData().rateCards,
        communications: Array.isArray(obj.communications) ? (obj.communications as AppDataSnapshot['communications']) : [],
        auditLogs: Array.isArray(obj.auditLogs) ? (obj.auditLogs as AppDataSnapshot['auditLogs']) : [],
        notifications: Array.isArray(obj.notifications) ? (obj.notifications as AppDataSnapshot['notifications']) : [],
        settings,
      },
    }
  }
}

export const repository: SepticFlowRepository = new LocalStorageRepository()
