import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Archive,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileCheck2,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  XCircle,
} from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import { EXCEPTION_STATUS_LABELS, hasPermission } from '@/domain/constants'
import type { ExceptionStatus, ServiceWorkRecord } from '@/domain/types'
import { workRecordSchema } from '@/domain/validation'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/ui/primitives'
import { Modal } from '@/components/ui/overlays'
import { formatDateTime } from '@/utils/format'
import { exportToCSV } from '@/utils/exporters'

export function WorkRecordsPage() {
  const navigate = useNavigate()
  const workRecords = useAppStore((s) => s.workRecords)
  const bookings = useAppStore((s) => s.bookings)
  const sites = useAppStore((s) => s.sites)
  const vehicles = useAppStore((s) => s.vehicles)
  const crew = useAppStore((s) => s.crew)
  const disposals = useAppStore((s) => s.disposals)
  const invoices = useAppStore((s) => s.invoices)
  const activeBranchId = useAppStore((s) => s.activeBranchId)
  const activeRole = useAppStore((s) => s.activeRole)
  const createWorkRecord = useAppStore((s) => s.createWorkRecord)
  const reviewWorkRecord = useAppStore((s) => s.reviewWorkRecord)
  const archiveWorkRecord = useAppStore((s) => s.archiveWorkRecord)
  const pushToast = useAppStore((s) => s.pushToast)

  const canCreate = hasPermission(activeRole, 'workRecords', 'create')
  const canReview = hasPermission(activeRole, 'workRecords', 'review')
  const canArchive = hasPermission(activeRole, 'workRecords', 'archive')
  const canExport = hasPermission(activeRole, 'workRecords', 'export')

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all_active')
  const [createOpen, setCreateOpen] = useState(false)
  const [reviewTarget, setReviewTarget] = useState<ServiceWorkRecord | null>(null)
  const [reviewNote, setReviewNote] = useState('')
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})

  const eligibleBookings = useMemo(
    () =>
      bookings.filter(
        (b) =>
          (activeBranchId === 'all' || b.branchId === activeBranchId) &&
          ['confirmed', 'allocated', 'in_progress'].includes(b.status) &&
          !workRecords.some((w) => w.bookingId === b.id && w.status !== 'archived')
      ),
    [bookings, workRecords, activeBranchId]
  )

  const [form, setForm] = useState({
    bookingId: eligibleBookings[0]?.id ?? '',
    vehicleId: vehicles[0]?.id ?? '',
    crewNames: crew.slice(0, 2).map((c) => c.nameAlias),
    actualStart: '2026-12-30T08:00',
    actualEnd: '2026-12-30T10:00',
    enteredQuantity: 1,
    quantityUnit: 'Load',
    observation: '',
    completionNote: '',
    exceptionStatus: 'none' as ExceptionStatus,
    exceptionDetail: '',
  })

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return workRecords.filter((w) => {
      if (activeBranchId !== 'all' && w.branchId !== activeBranchId) return false
      if (statusFilter === 'all_active' && w.status === 'archived') return false
      if (statusFilter === 'exceptions' && w.exceptionStatus === 'none') return false
      if (!['all', 'all_active', 'exceptions'].includes(statusFilter) && w.status !== statusFilter) return false
      const bkg = bookings.find((b) => b.id === w.bookingId)
      const site = bkg ? sites.find((s) => s.id === bkg.siteId) : undefined
      if (
        q &&
        !w.refCode.toLowerCase().includes(q) &&
        !(bkg?.refCode.toLowerCase().includes(q) ?? false) &&
        !(site?.customerName.toLowerCase().includes(q) ?? false) &&
        !w.completionNote.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [workRecords, bookings, sites, activeBranchId, statusFilter, search])

  const openCreate = () => {
    const bkg = eligibleBookings[0]
    setFormErrors({})
    setForm({
      bookingId: bkg?.id ?? '',
      vehicleId: vehicles.find((v) => !bkg || v.branchId === bkg.branchId)?.id ?? vehicles[0]?.id ?? '',
      crewNames: crew
        .filter((c) => !bkg || c.branchId === bkg.branchId)
        .slice(0, 2)
        .map((c) => c.nameAlias),
      actualStart: bkg ? bkg.plannedStart.slice(0, 16) : '2026-12-30T08:00',
      actualEnd: bkg ? bkg.plannedEnd.slice(0, 16) : '2026-12-30T10:00',
      enteredQuantity: bkg?.quantity ?? 1,
      quantityUnit: bkg?.chargeBasis === 'Per 1,000 L' ? '1,000 L' : 'Load',
      observation: 'Site access matched scheduled window. Administrative note recorded.',
      completionNote: 'Visit logged complete (demo administrative record).',
      exceptionStatus: 'none',
      exceptionDetail: '',
    })
    setCreateOpen(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = workRecordSchema.safeParse(form)
    if (!parsed.success) {
      const errs: Record<string, string> = {}
      for (const issue of parsed.error.issues) errs[String(issue.path[0])] = issue.message
      setFormErrors(errs)
      return
    }
    const bkg = bookings.find((b) => b.id === parsed.data.bookingId)
    if (!bkg) {
      pushToast({ title: 'Select a valid booking', type: 'error' })
      return
    }
    const res = createWorkRecord({
      branchId: bkg.branchId,
      bookingId: parsed.data.bookingId,
      vehicleId: parsed.data.vehicleId,
      crewNames: parsed.data.crewNames,
      actualStart: new Date(parsed.data.actualStart).toISOString(),
      actualEnd: new Date(parsed.data.actualEnd).toISOString(),
      enteredQuantity: parsed.data.enteredQuantity,
      quantityUnit: parsed.data.quantityUnit,
      observation: parsed.data.observation,
      completionNote: parsed.data.completionNote,
      exceptionStatus: parsed.data.exceptionStatus,
      exceptionDetail: parsed.data.exceptionDetail,
    })
    if (!res.ok) {
      pushToast({ title: 'Could not log work record', description: res.error, type: 'error' })
      return
    }
    setCreateOpen(false)
  }

  const handleExport = () => {
    exportToCSV(
      'leo-septicflow-work-records.csv',
      ['Ref', 'Booking', 'Vehicle', 'Actual Start', 'Actual End', 'Qty Entered', 'Unit', 'Exception', 'Review Status', 'Completion Note'],
      filtered.map((w) => [
        w.refCode,
        bookings.find((b) => b.id === w.bookingId)?.refCode ?? '',
        vehicles.find((v) => v.id === w.vehicleId)?.code ?? '',
        w.actualStart,
        w.actualEnd,
        w.enteredQuantity,
        w.quantityUnit,
        w.exceptionStatus,
        w.status,
        w.completionNote,
      ])
    )
    pushToast({ title: 'Work records exported to CSV', type: 'success' })
  }

  return (
    <div className="space-y-4">
      <Card className="p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-[var(--text-tertiary)]" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search WRK ref, booking, customer…" className="pl-8" />
            </div>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-auto min-w-[160px]" aria-label="Filter work records">
              <option value="all_active">Active Records</option>
              <option value="pending_review">Pending Review</option>
              <option value="reviewed">Reviewed / Approved</option>
              <option value="exceptions">Exceptions Only</option>
              <option value="rejected">Rejected / Reopened</option>
              <option value="all">All (incl. Archived)</option>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            {canExport && (
              <Button variant="outline" size="sm" onClick={handleExport}>
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
            )}
            {canCreate && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" /> Log Work Record
              </Button>
            )}
          </div>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="h-5 w-5" />}
          title="No service work records found"
          description="Administrative completion records logged against bookings appear here for supervisor review."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-color)] bg-[var(--bg-subtle)]/60 text-[11px] font-semibold text-[var(--text-secondary)] uppercase">
                <tr>
                  <th className="px-3.5 py-2.5">Ref</th>
                  <th className="px-3.5 py-2.5">Booking &amp; Site</th>
                  <th className="px-3.5 py-2.5">Recorded Window</th>
                  <th className="px-3.5 py-2.5">Entered Qty</th>
                  <th className="px-3.5 py-2.5">Disposal Ref</th>
                  <th className="px-3.5 py-2.5">Exception</th>
                  <th className="px-3.5 py-2.5">Review</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {filtered.map((w) => {
                  const bkg = bookings.find((b) => b.id === w.bookingId)
                  const site = bkg ? sites.find((s) => s.id === bkg.siteId) : undefined
                  const dsp = disposals.find((d) => d.workRecordId === w.id && d.reviewStatus !== 'archived')
                  const inv = invoices.find((i) => i.workRecordId === w.id && i.status !== 'void_reversed' && i.status !== 'archived')
                  return (
                    <tr key={w.id} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="px-3.5 py-2.5 font-semibold text-[var(--accent-text)] whitespace-nowrap">{w.refCode}</td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-medium text-[var(--text-primary)]">{bkg?.refCode ?? '—'} · {site?.customerName ?? ''}</div>
                        <div className="text-[11px] text-[var(--text-tertiary)] truncate max-w-[230px]">{w.completionNote}</div>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-[var(--text-secondary)]">
                        <div>{formatDateTime(w.actualStart)}</div>
                        <div className="text-[10px] text-[var(--text-tertiary)]">to {formatDateTime(w.actualEnd)}</div>
                      </td>
                      <td className="tabular-nums px-3.5 py-2.5 whitespace-nowrap font-medium text-[var(--text-primary)]">
                        {w.enteredQuantity} {w.quantityUnit}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        {dsp && dsp.receiptReference ? (
                          <Badge tone={dsp.reviewStatus === 'discrepancy' ? 'rose' : 'emerald'}>{dsp.receiptReference}</Badge>
                        ) : (
                          <Badge tone="rose">Missing</Badge>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5">
                        {w.exceptionStatus === 'none' ? (
                          <Badge tone="slate">None</Badge>
                        ) : (
                          <Badge tone="amber">{EXCEPTION_STATUS_LABELS[w.exceptionStatus] ?? w.exceptionStatus}</Badge>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5"><StatusBadge status={w.status} /></td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          {canReview && w.status !== 'archived' && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setReviewTarget(w)
                                setReviewNote(w.reviewNote ?? '')
                              }}
                            >
                              Review
                            </Button>
                          )}
                          {(!dsp || !dsp.receiptReference) && (
                            <button
                              type="button"
                              onClick={() => navigate(`/disposal?workRecordId=${w.id}`)}
                              title="Attach disposal receipt reference"
                              className="rounded p-1.5 text-[var(--accent-text)] hover:bg-[var(--accent-soft)] cursor-pointer"
                            >
                              <FileCheck2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {w.status === 'reviewed' && !inv && (
                            <button
                              type="button"
                              onClick={() => navigate(`/invoices?workRecordId=${w.id}`)}
                              title="Generate demo invoice"
                              className="rounded p-1.5 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 cursor-pointer"
                            >
                              <Receipt className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canArchive && (
                            <button
                              type="button"
                              onClick={() => archiveWorkRecord(w.id, w.status === 'archived')}
                              title={w.status === 'archived' ? 'Restore' : 'Archive'}
                              className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                            >
                              {w.status === 'archived' ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create Work Record Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Log Service Work Record (Administrative Only)"
        subtitle="Administrative completion details only — no operational, chemical, or safety-clearance instructions."
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handleSubmit} disabled={eligibleBookings.length === 0}>
              Save Work Record
            </Button>
          </>
        }
      >
        {eligibleBookings.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
            No confirmed or allocated bookings are awaiting a work record. Create and confirm a booking first.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Booking" required error={formErrors.bookingId} className="sm:col-span-2">
              <Select value={form.bookingId} onChange={(e) => setForm({ ...form, bookingId: e.target.value })}>
                {eligibleBookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.refCode} · {sites.find((s) => s.id === b.siteId)?.customerName ?? ''} ({b.status})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Actual Recorded Start" required error={formErrors.actualStart}>
              <Input type="datetime-local" value={form.actualStart} onChange={(e) => setForm({ ...form, actualStart: e.target.value })} />
            </Field>
            <Field label="Actual Recorded End" required error={formErrors.actualEnd}>
              <Input type="datetime-local" value={form.actualEnd} onChange={(e) => setForm({ ...form, actualEnd: e.target.value })} />
            </Field>
            <Field label="Quantity as Entered" required error={formErrors.enteredQuantity}>
              <Input type="number" step="0.5" min="0.5" value={form.enteredQuantity} onChange={(e) => setForm({ ...form, enteredQuantity: Number(e.target.value) })} />
            </Field>
            <Field label="Unit" required error={formErrors.quantityUnit}>
              <Input value={form.quantityUnit} onChange={(e) => setForm({ ...form, quantityUnit: e.target.value })} />
            </Field>
            <Field label="Vehicle" required error={formErrors.vehicleId}>
              <Select value={form.vehicleId} onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}>
                {vehicles.map((v) => <option key={v.id} value={v.id}>{v.code} — {v.label}</option>)}
              </Select>
            </Field>
            <Field label="Exception Status" required>
              <Select value={form.exceptionStatus} onChange={(e) => setForm({ ...form, exceptionStatus: e.target.value as ExceptionStatus })}>
                {Object.entries(EXCEPTION_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </Select>
            </Field>
            <Field label="Observation" required error={formErrors.observation} className="sm:col-span-2">
              <Textarea value={form.observation} onChange={(e) => setForm({ ...form, observation: e.target.value })} />
            </Field>
            <Field label="Completion Note" required error={formErrors.completionNote} className="sm:col-span-2">
              <Textarea value={form.completionNote} onChange={(e) => setForm({ ...form, completionNote: e.target.value })} />
            </Field>
          </form>
        )}
      </Modal>

      {/* Supervisor Review Modal */}
      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={`Supervisor Review · ${reviewTarget?.refCode ?? ''}`}
        subtitle="Administrative review only — never implies real-world safety clearance."
        size="md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setReviewTarget(null)}>Close</Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                if (!reviewTarget) return
                reviewWorkRecord(reviewTarget.id, 'reopened', reviewNote || 'Reopened for correction.')
                setReviewTarget(null)
              }}
            >
              Reopen
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                if (!reviewTarget) return
                reviewWorkRecord(reviewTarget.id, 'rejected', reviewNote || 'Rejected pending clarification.')
                setReviewTarget(null)
              }}
            >
              <XCircle className="h-3.5 w-3.5" /> Reject
            </Button>
            <Button
              size="sm"
              onClick={() => {
                if (!reviewTarget) return
                reviewWorkRecord(reviewTarget.id, 'reviewed', reviewNote || 'Reviewed and cleared for demo billing.')
                setReviewTarget(null)
              }}
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Clear
            </Button>
          </>
        }
      >
        {reviewTarget && (
          <div className="space-y-3 text-xs">
            <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)]/40 p-3 space-y-1">
              <div><span className="text-[var(--text-tertiary)]">Observation:</span> {reviewTarget.observation}</div>
              <div><span className="text-[var(--text-tertiary)]">Completion Note:</span> {reviewTarget.completionNote}</div>
              <div><span className="text-[var(--text-tertiary)]">Quantity Entered:</span> <strong>{reviewTarget.enteredQuantity} {reviewTarget.quantityUnit}</strong></div>
            </div>
            <Field label="Supervisor Review Note">
              <Textarea value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} placeholder="Add verification note or reason for rejection…" />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  )
}
