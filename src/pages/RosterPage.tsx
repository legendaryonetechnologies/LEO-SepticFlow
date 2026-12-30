import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  Archive,
  Calendar,
  CheckCircle2,
  Download,
  List,
  Plus,
  RotateCcw,
  Wrench,
} from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import { hasPermission, SHIFT_LABELS } from '@/domain/constants'
import { findVehicleConflicts } from '@/domain/calculations'
import type { ShiftLabel } from '@/domain/types'
import { rosterSchema } from '@/domain/validation'
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/ui/primitives'
import { Modal } from '@/components/ui/overlays'
import { formatDate, formatTime } from '@/utils/format'
import { exportToCSV } from '@/utils/exporters'

const CALENDAR_DAYS = [
  '2026-12-26',
  '2026-12-27',
  '2026-12-28',
  '2026-12-29',
  '2026-12-30',
  '2026-12-31',
  '2027-01-01',
]

export function RosterPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const roster = useAppStore((s) => s.roster)
  const vehicles = useAppStore((s) => s.vehicles)
  const crew = useAppStore((s) => s.crew)
  const bookings = useAppStore((s) => s.bookings)
  const sites = useAppStore((s) => s.sites)
  const branches = useAppStore((s) => s.branches)
  const activeBranchId = useAppStore((s) => s.activeBranchId)
  const activeRole = useAppStore((s) => s.activeRole)
  const allocateRoster = useAppStore((s) => s.allocateRoster)
  const releaseRosterHold = useAppStore((s) => s.releaseRosterHold)
  const archiveRoster = useAppStore((s) => s.archiveRoster)
  const pushToast = useAppStore((s) => s.pushToast)

  const canCreate = hasPermission(activeRole, 'roster', 'create')
  const canApprove = hasPermission(activeRole, 'roster', 'approve')
  const canArchive = hasPermission(activeRole, 'roster', 'archive')
  const canExport = hasPermission(activeRole, 'roster', 'export')

  const [viewMode, setViewMode] = useState<'calendar' | 'table'>('calendar')
  const [modalOpen, setModalOpen] = useState(false)
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})

  const defaultBranch = activeBranchId === 'all' ? branches[0]?.id ?? 'br-chn' : activeBranchId
  const [form, setForm] = useState({
    branchId: defaultBranch,
    vehicleId: vehicles.find((v) => v.branchId === defaultBranch)?.id ?? vehicles[0]?.id ?? '',
    crewNames: crew.filter((c) => c.branchId === defaultBranch).slice(0, 2).map((c) => c.nameAlias),
    shift: 'Morning (06:00–12:00)' as ShiftLabel,
    bookingId: '',
    startTime: '2026-12-31T08:00',
    endTime: '2026-12-31T10:30',
    maintenanceHold: false,
    holdReason: '',
    notes: '',
  })

  useEffect(() => {
    const bkgId = searchParams.get('bookingId')
    if (bkgId && canCreate) {
      const bkg = bookings.find((b) => b.id === bkgId)
      if (bkg) {
        const brVehicles = vehicles.filter((v) => v.branchId === bkg.branchId && v.status !== 'maintenance_hold')
        const brCrew = crew.filter((c) => c.branchId === bkg.branchId).slice(0, 2)
        setForm({
          branchId: bkg.branchId,
          vehicleId: brVehicles[0]?.id ?? '',
          crewNames: brCrew.map((c) => c.nameAlias),
          shift: 'Morning (06:00–12:00)',
          bookingId: bkg.id,
          startTime: bkg.plannedStart.slice(0, 16),
          endTime: bkg.plannedEnd.slice(0, 16),
          maintenanceHold: false,
          holdReason: '',
          notes: '',
        })
        setModalOpen(true)
        setSearchParams({}, { replace: true })
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const branchVehicles = useMemo(
    () => (activeBranchId === 'all' ? vehicles : vehicles.filter((v) => v.branchId === activeBranchId)),
    [vehicles, activeBranchId]
  )

  const branchRoster = useMemo(
    () => (activeBranchId === 'all' ? roster : roster.filter((r) => r.branchId === activeBranchId)),
    [roster, activeBranchId]
  )

  const formBranchVehicles = useMemo(
    () => vehicles.filter((v) => v.branchId === form.branchId),
    [vehicles, form.branchId]
  )
  const formBranchCrew = useMemo(
    () => crew.filter((c) => c.branchId === form.branchId && c.active),
    [crew, form.branchId]
  )
  const formBranchBookings = useMemo(
    () =>
      bookings.filter(
        (b) => b.branchId === form.branchId && ['confirmed', 'quote_approved', 'allocated'].includes(b.status)
      ),
    [bookings, form.branchId]
  )

  // Live conflict checker preview
  const liveConflicts = useMemo(() => {
    if (!form.vehicleId || !form.startTime || !form.endTime) return []
    return findVehicleConflicts(roster, {
      vehicleId: form.vehicleId,
      startTime: new Date(form.startTime).toISOString(),
      endTime: new Date(form.endTime).toISOString(),
      crewNames: form.crewNames,
    })
  }, [roster, form.vehicleId, form.startTime, form.endTime, form.crewNames])

  const openNew = () => {
    const br = activeBranchId === 'all' ? branches[0]?.id ?? 'br-chn' : activeBranchId
    const v = vehicles.find((x) => x.branchId === br && x.status !== 'maintenance_hold') ?? vehicles[0]
    setFormErrors({})
    setForm({
      branchId: br,
      vehicleId: v?.id ?? '',
      crewNames: crew.filter((c) => c.branchId === br).slice(0, 2).map((c) => c.nameAlias),
      shift: 'Morning (06:00–12:00)',
      bookingId: '',
      startTime: '2026-12-31T08:00',
      endTime: '2026-12-31T11:00',
      maintenanceHold: false,
      holdReason: '',
      notes: '',
    })
    setModalOpen(true)
  }

  const toggleCrew = (name: string) => {
    setForm((f) => ({
      ...f,
      crewNames: f.crewNames.includes(name)
        ? f.crewNames.filter((x) => x !== name)
        : [...f.crewNames, name],
    }))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = rosterSchema.safeParse(form)
    if (!parsed.success) {
      const errs: Record<string, string> = {}
      for (const issue of parsed.error.issues) errs[String(issue.path[0])] = issue.message
      setFormErrors(errs)
      return
    }
    const res = allocateRoster({
      branchId: parsed.data.branchId,
      vehicleId: parsed.data.vehicleId,
      crewNames: parsed.data.crewNames,
      shift: parsed.data.shift,
      bookingId: parsed.data.bookingId || undefined,
      startTime: new Date(parsed.data.startTime).toISOString(),
      endTime: new Date(parsed.data.endTime).toISOString(),
      maintenanceHold: parsed.data.maintenanceHold,
      holdReason: parsed.data.holdReason,
      status: parsed.data.maintenanceHold ? 'maintenance_hold' : 'scheduled',
      notes: parsed.data.notes,
    })
    if (!res.ok) {
      pushToast({ title: 'Allocation conflict', description: res.error, type: 'error' })
      return
    }
    setModalOpen(false)
  }

  const handleExport = () => {
    exportToCSV(
      'leo-septicflow-roster.csv',
      ['Ref', 'Vehicle', 'Crew', 'Shift', 'Booking', 'Start', 'End', 'Hours', 'Hold', 'Status'],
      branchRoster.map((r) => [
        r.refCode,
        vehicles.find((v) => v.id === r.vehicleId)?.code ?? r.vehicleId,
        r.crewNames.join(' | '),
        r.shift,
        bookings.find((b) => b.id === r.bookingId)?.refCode ?? '',
        r.startTime,
        r.endTime,
        r.scheduledHours,
        r.maintenanceHold ? 'YES' : 'NO',
        r.status,
      ])
    )
    pushToast({ title: 'Roster exported to CSV', type: 'success' })
  }

  return (
    <div className="space-y-4">
      <Card className="p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              Vehicle &amp; Crew Availability Calendar
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Conflict checks block double-allocation and maintenance-hold overlaps (no live vehicle telemetry).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-[var(--border-color)] p-0.5">
              <button type="button" onClick={() => setViewMode('calendar')} aria-label="Calendar grid" className={`rounded-md p-1.5 cursor-pointer ${viewMode === 'calendar' ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]' : 'text-[var(--text-tertiary)]'}`}>
                <Calendar className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => setViewMode('table')} aria-label="Table view" className={`rounded-md p-1.5 cursor-pointer ${viewMode === 'table' ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]' : 'text-[var(--text-tertiary)]'}`}>
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
            {canExport && (
              <Button variant="outline" size="sm" onClick={handleExport}>
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
            )}
            {canCreate && (
              <Button size="sm" onClick={openNew}>
                <Plus className="h-3.5 w-3.5" /> Allocate / Hold
              </Button>
            )}
          </div>
        </div>
      </Card>

      {viewMode === 'calendar' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-color)] bg-[var(--bg-subtle)]/70">
                  <th className="sticky left-0 z-10 w-48 border-r border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 py-2.5 text-[11px] font-semibold text-[var(--text-secondary)] uppercase">
                    Vehicle Unit
                  </th>
                  {CALENDAR_DAYS.map((day) => (
                    <th key={day} className="border-r border-[var(--border-color)] px-2 py-2.5 text-center text-[11px] font-semibold text-[var(--text-secondary)] last:border-r-0">
                      <div className={day === '2026-12-30' ? 'text-[var(--accent-text)]' : ''}>
                        {formatDate(day)}
                      </div>
                      {day === '2026-12-30' && <span className="text-[9px] uppercase text-[var(--accent-text)]">Today</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {branchVehicles.map((v) => (
                  <tr key={v.id}>
                    <td className="sticky left-0 z-10 border-r border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-3 align-top">
                      <div className="font-semibold text-[var(--text-primary)]">{v.code}</div>
                      <div className="text-[11px] text-[var(--text-tertiary)]">{v.capacityLitres.toLocaleString('en-IN')} L Label</div>
                      <div className="mt-1"><StatusBadge status={v.status} /></div>
                    </td>
                    {CALENDAR_DAYS.map((day) => {
                      const entries = branchRoster.filter(
                        (r) =>
                          r.vehicleId === v.id &&
                          r.status !== 'archived' &&
                          r.status !== 'cancelled' &&
                          r.startTime.slice(0, 10) <= day &&
                          r.endTime.slice(0, 10) >= day
                      )
                      return (
                        <td
                          key={day}
                          className={`border-r border-[var(--border-color)] p-1.5 align-top last:border-r-0 ${
                            day === '2026-12-30' ? 'bg-[var(--accent-soft)]/25' : ''
                          }`}
                        >
                          <div className="space-y-1">
                            {entries.map((e) => {
                              const bkg = bookings.find((b) => b.id === e.bookingId)
                              const site = bkg ? sites.find((s) => s.id === bkg.siteId) : undefined
                              return (
                                <div
                                  key={e.id}
                                  className={`rounded-md border p-1.5 text-[10px] leading-tight ${
                                    e.maintenanceHold
                                      ? 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
                                      : e.status === 'completed'
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200'
                                      : 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent-text)]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between font-semibold">
                                    <span>{e.refCode}</span>
                                    {e.maintenanceHold && <Wrench className="h-2.5 w-2.5" />}
                                  </div>
                                  <div className="truncate font-medium">
                                    {e.maintenanceHold ? e.holdReason || 'Maintenance Hold' : site?.customerName ?? bkg?.refCode ?? 'Assigned'}
                                  </div>
                                  <div className="opacity-75">
                                    {formatTime(e.startTime)} · {e.scheduledHours}h
                                  </div>
                                  {e.maintenanceHold && canApprove && (
                                    <button
                                      type="button"
                                      onClick={() => releaseRosterHold(e.id)}
                                      className="mt-1 inline-flex items-center gap-0.5 rounded bg-white/80 px-1.5 py-0.5 text-[9px] font-semibold text-rose-800 hover:bg-white cursor-pointer"
                                    >
                                      Clear Hold
                                    </button>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-color)] bg-[var(--bg-subtle)]/60 text-[11px] font-semibold text-[var(--text-secondary)] uppercase">
                <tr>
                  <th className="px-3.5 py-2.5">Ref</th>
                  <th className="px-3.5 py-2.5">Vehicle</th>
                  <th className="px-3.5 py-2.5">Crew</th>
                  <th className="px-3.5 py-2.5">Shift</th>
                  <th className="px-3.5 py-2.5">Booking</th>
                  <th className="px-3.5 py-2.5">Hours</th>
                  <th className="px-3.5 py-2.5">Hold</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {branchRoster.map((r) => (
                  <tr key={r.id} className="hover:bg-[var(--bg-subtle)]/40">
                    <td className="px-3.5 py-2.5 font-semibold text-[var(--accent-text)]">{r.refCode}</td>
                    <td className="px-3.5 py-2.5 font-medium text-[var(--text-primary)]">
                      {vehicles.find((v) => v.id === r.vehicleId)?.code ?? r.vehicleId}
                    </td>
                    <td className="px-3.5 py-2.5 text-[var(--text-secondary)]">{r.crewNames.join(', ')}</td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap text-[var(--text-secondary)]">{r.shift}</td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap text-[var(--text-secondary)]">
                      {bookings.find((b) => b.id === r.bookingId)?.refCode ?? '—'}
                    </td>
                    <td className="tabular-nums px-3.5 py-2.5 text-[var(--text-primary)]">{r.scheduledHours}h</td>
                    <td className="px-3.5 py-2.5">
                      {r.maintenanceHold ? <Badge tone="rose">Hold</Badge> : <Badge tone="slate">No</Badge>}
                    </td>
                    <td className="px-3.5 py-2.5"><StatusBadge status={r.status} /></td>
                    <td className="px-3.5 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {r.maintenanceHold && canApprove && (
                          <Button size="sm" variant="outline" onClick={() => releaseRosterHold(r.id)}>
                            Clear Hold
                          </Button>
                        )}
                        {canArchive && (
                          <button
                            type="button"
                            onClick={() => archiveRoster(r.id, r.status === 'archived')}
                            className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                            title={r.status === 'archived' ? 'Restore' : 'Archive'}
                          >
                            {r.status === 'archived' ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Allocate / Hold Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Allocate Vehicle & Crew / Record Hold"
        subtitle="Real-time overlap validation prevents conflicting vehicle or crew assignments."
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handleSubmit} disabled={liveConflicts.length > 0}>
              {form.maintenanceHold ? 'Place Maintenance Hold' : 'Save Allocation'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {liveConflicts.length > 0 ? (
            <div className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2.5 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <div className="font-semibold">Schedule Conflict Detected</div>
                <p>{liveConflicts[0].reason}</p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>No overlapping vehicle or crew conflict for selected window.</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Branch / Hub" required>
              <Select
                value={form.branchId}
                onChange={(e) => {
                  const br = e.target.value
                  setForm({
                    ...form,
                    branchId: br,
                    vehicleId: vehicles.find((v) => v.branchId === br)?.id ?? '',
                    crewNames: crew.filter((c) => c.branchId === br).slice(0, 2).map((c) => c.nameAlias),
                    bookingId: '',
                  })
                }}
              >
                {branches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
              </Select>
            </Field>
            <Field label="Vehicle ID" required error={formErrors.vehicleId}>
              <Select value={form.vehicleId} onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}>
                {formBranchVehicles.map((v) => (
                  <option key={v.id} value={v.id}>{v.code} — {v.label} ({v.status})</option>
                ))}
              </Select>
            </Field>
            <Field label="Shift" required>
              <Select value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value as ShiftLabel })}>
                {SHIFT_LABELS.map((s) => <option key={s} value={s}>{s}</option>)}
              </Select>
            </Field>
            <Field label="Linked Booking (Optional for holds)">
              <Select value={form.bookingId} onChange={(e) => setForm({ ...form, bookingId: e.target.value })} disabled={form.maintenanceHold}>
                <option value="">No booking linked</option>
                {formBranchBookings.map((b) => (
                  <option key={b.id} value={b.id}>{b.refCode} · {sites.find((s) => s.id === b.siteId)?.customerName ?? ''}</option>
                ))}
              </Select>
            </Field>
            <Field label="Start Time" required error={formErrors.startTime}>
              <Input type="datetime-local" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
            </Field>
            <Field label="End Time" required error={formErrors.endTime}>
              <Input type="datetime-local" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} />
            </Field>
          </div>

          <Field label="Assigned Crew (Select at least one)" required error={formErrors.crewNames}>
            <div className="flex flex-wrap gap-2">
              {formBranchCrew.map((c) => {
                const selected = form.crewNames.includes(c.nameAlias)
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleCrew(c.nameAlias)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {c.nameAlias}
                  </button>
                )
              })}
            </div>
          </Field>

          <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
            <input
              type="checkbox"
              checked={form.maintenanceHold}
              onChange={(e) => setForm({ ...form, maintenanceHold: e.target.checked, bookingId: '' })}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            Place vehicle on administrative maintenance hold
          </label>

          {form.maintenanceHold && (
            <Field label="Hold Reason (Demo)">
              <Input value={form.holdReason} onChange={(e) => setForm({ ...form, holdReason: e.target.value })} placeholder="e.g., Scheduled tyre check label" />
            </Field>
          )}

          <Field label="Notes">
            <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional dispatch note…" />
          </Field>
        </form>
      </Modal>
    </div>
  )
}
