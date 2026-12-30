import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  FileCheck2,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import { hasPermission } from '@/domain/constants'
import type { DisposalRecord, DisposalReviewStatus } from '@/domain/types'
import { disposalSchema } from '@/domain/validation'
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
import { formatDate } from '@/utils/format'
import { exportToCSV } from '@/utils/exporters'

export function DisposalPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const disposals = useAppStore((s) => s.disposals)
  const workRecords = useAppStore((s) => s.workRecords)
  const bookings = useAppStore((s) => s.bookings)
  const sites = useAppStore((s) => s.sites)
  const crew = useAppStore((s) => s.crew)
  const settings = useAppStore((s) => s.settings)
  const activeBranchId = useAppStore((s) => s.activeBranchId)
  const activeRole = useAppStore((s) => s.activeRole)
  const createDisposalRecord = useAppStore((s) => s.createDisposalRecord)
  const updateDisposalRecord = useAppStore((s) => s.updateDisposalRecord)
  const reviewDisposalRecord = useAppStore((s) => s.reviewDisposalRecord)
  const archiveDisposalRecord = useAppStore((s) => s.archiveDisposalRecord)
  const pushToast = useAppStore((s) => s.pushToast)

  const canCreate = hasPermission(activeRole, 'disposal', 'create')
  const canReview = hasPermission(activeRole, 'disposal', 'review')
  const canArchive = hasPermission(activeRole, 'disposal', 'archive')
  const canExport = hasPermission(activeRole, 'disposal', 'export')

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all_active')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<DisposalRecord | null>(null)
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})

  const [form, setForm] = useState({
    workRecordId: '',
    disposalLocationLabel: settings.disposalLocations[0] ?? 'Zone-A Treatment Bay (Label)',
    receiptReference: '',
    recordedQuantity: 1,
    quantityUnit: 'Load',
    disposalDate: '2026-12-30',
    staffAlias: crew[0]?.nameAlias ?? 'Arjun P. (Driver)',
    reviewStatus: 'pending_review' as DisposalReviewStatus,
    discrepancyNote: '',
  })

  useEffect(() => {
    const wrkId = searchParams.get('workRecordId')
    if (wrkId && canCreate) {
      const work = workRecords.find((w) => w.id === wrkId)
      const existing = disposals.find((d) => d.workRecordId === wrkId && d.reviewStatus !== 'archived')
      if (existing) {
        openEdit(existing)
      } else if (work) {
        setEditing(null)
        setForm({
          workRecordId: work.id,
          disposalLocationLabel: settings.disposalLocations[0] ?? 'Zone-A Treatment Bay (Label)',
          receiptReference: '',
          recordedQuantity: work.enteredQuantity,
          quantityUnit: work.quantityUnit,
          disposalDate: work.actualEnd.slice(0, 10),
          staffAlias: work.crewNames[0] ?? crew[0]?.nameAlias ?? '',
          reviewStatus: 'pending_review',
          discrepancyNote: '',
        })
        setModalOpen(true)
      }
      setSearchParams({}, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const branchWork = useMemo(
    () =>
      workRecords.filter(
        (w) => (activeBranchId === 'all' || w.branchId === activeBranchId) && w.status !== 'archived'
      ),
    [workRecords, activeBranchId]
  )

  const missingWorkRecords = useMemo(
    () =>
      branchWork.filter(
        (w) =>
          !disposals.some(
            (d) => d.workRecordId === w.id && d.reviewStatus !== 'archived' && d.receiptReference.trim().length > 0
          )
      ),
    [branchWork, disposals]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return disposals.filter((d) => {
      if (activeBranchId !== 'all' && d.branchId !== activeBranchId) return false
      if (statusFilter === 'all_active' && d.reviewStatus === 'archived') return false
      if (statusFilter !== 'all' && statusFilter !== 'all_active' && d.reviewStatus !== statusFilter) return false
      const wrk = workRecords.find((w) => w.id === d.workRecordId)
      if (
        q &&
        !d.refCode.toLowerCase().includes(q) &&
        !d.receiptReference.toLowerCase().includes(q) &&
        !d.disposalLocationLabel.toLowerCase().includes(q) &&
        !(wrk?.refCode.toLowerCase().includes(q) ?? false)
      ) {
        return false
      }
      return true
    })
  }, [disposals, workRecords, activeBranchId, statusFilter, search])

  const openCreate = (presetWorkId?: string) => {
    const work = workRecords.find((w) => w.id === presetWorkId) ?? branchWork[0]
    setEditing(null)
    setFormErrors({})
    setForm({
      workRecordId: work?.id ?? '',
      disposalLocationLabel: settings.disposalLocations[0] ?? 'Zone-A Treatment Bay (Label)',
      receiptReference: '',
      recordedQuantity: work?.enteredQuantity ?? 1,
      quantityUnit: work?.quantityUnit ?? 'Load',
      disposalDate: '2026-12-30',
      staffAlias: work?.crewNames[0] ?? crew[0]?.nameAlias ?? '',
      reviewStatus: 'pending_review',
      discrepancyNote: '',
    })
    setModalOpen(true)
  }

  const openEdit = (d: DisposalRecord) => {
    setEditing(d)
    setFormErrors({})
    setForm({
      workRecordId: d.workRecordId,
      disposalLocationLabel: d.disposalLocationLabel,
      receiptReference: d.receiptReference,
      recordedQuantity: d.recordedQuantity,
      quantityUnit: d.quantityUnit,
      disposalDate: d.disposalDate,
      staffAlias: d.staffAlias,
      reviewStatus: d.reviewStatus === 'missing' ? 'pending_review' : d.reviewStatus,
      discrepancyNote: d.discrepancyNote ?? '',
    })
    setModalOpen(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = disposalSchema.safeParse(form)
    if (!parsed.success) {
      const errs: Record<string, string> = {}
      for (const issue of parsed.error.issues) errs[String(issue.path[0])] = issue.message
      setFormErrors(errs)
      return
    }
    const work = workRecords.find((w) => w.id === parsed.data.workRecordId)
    if (!work) return

    const res = editing
      ? updateDisposalRecord(editing.id, {
          ...parsed.data,
          bookingId: work.bookingId,
          branchId: work.branchId,
        })
      : createDisposalRecord({
          ...parsed.data,
          bookingId: work.bookingId,
          branchId: work.branchId,
        })
    if (!res.ok) {
      pushToast({ title: 'Could not save disposal record', description: res.error, type: 'error' })
      return
    }
    if (editing) {
      pushToast({ title: 'Disposal record updated', description: editing.refCode, type: 'success' })
    }
    setModalOpen(false)
  }

  const handleExport = () => {
    exportToCSV(
      'leo-septicflow-disposal-docs.csv',
      ['Ref', 'Work Record', 'Location Label', 'Receipt Ref', 'Quantity', 'Unit', 'Date', 'Staff', 'Review Status', 'Discrepancy'],
      filtered.map((d) => [
        d.refCode,
        workRecords.find((w) => w.id === d.workRecordId)?.refCode ?? '',
        d.disposalLocationLabel,
        d.receiptReference,
        d.recordedQuantity,
        d.quantityUnit,
        d.disposalDate,
        d.staffAlias,
        d.reviewStatus,
        d.discrepancyNote ?? '',
      ])
    )
    pushToast({ title: 'Disposal docs exported to CSV', type: 'success' })
  }

  return (
    <div className="space-y-4">
      {/* Missing Records Queue Banner */}
      {missingWorkRecords.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              <strong>{missingWorkRecords.length}</strong> completed work record(s) are missing a manual disposal receipt reference (fictional demo tracking only).
            </span>
          </div>
          {canCreate && (
            <Button size="sm" variant="outline" onClick={() => openCreate(missingWorkRecords[0].id)}>
              Attach Next Missing Ref ({missingWorkRecords[0].refCode})
            </Button>
          )}
        </div>
      )}

      <Card className="p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-[var(--text-tertiary)]" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search DSP ref, receipt, location…" className="pl-8" />
            </div>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-auto min-w-[160px]" aria-label="Filter disposal records">
              <option value="all_active">Active Records</option>
              <option value="missing">Missing Ref</option>
              <option value="pending_review">Pending Review</option>
              <option value="reviewed">Reviewed</option>
              <option value="discrepancy">Discrepancy</option>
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
              <Button size="sm" onClick={() => openCreate()}>
                <Plus className="h-3.5 w-3.5" /> Add Receipt Ref
              </Button>
            )}
          </div>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FileCheck2 className="h-5 w-5" />}
          title="No disposal documentation records match"
          description="Attach fictional disposal receipt references to link completed visits — no regulatory certification implied."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-color)] bg-[var(--bg-subtle)]/60 text-[11px] font-semibold text-[var(--text-secondary)] uppercase">
                <tr>
                  <th className="px-3.5 py-2.5">Ref</th>
                  <th className="px-3.5 py-2.5">Job &amp; Site</th>
                  <th className="px-3.5 py-2.5">Disposal Location Label</th>
                  <th className="px-3.5 py-2.5">Receipt / Ref</th>
                  <th className="px-3.5 py-2.5">Qty</th>
                  <th className="px-3.5 py-2.5">Date</th>
                  <th className="px-3.5 py-2.5">Staff</th>
                  <th className="px-3.5 py-2.5">Review</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {filtered.map((d) => {
                  const wrk = workRecords.find((w) => w.id === d.workRecordId)
                  const bkg = bookings.find((b) => b.id === d.bookingId)
                  const site = bkg ? sites.find((s) => s.id === bkg.siteId) : undefined
                  return (
                    <tr key={d.id} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="px-3.5 py-2.5 font-semibold text-[var(--accent-text)] whitespace-nowrap">{d.refCode}</td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-medium text-[var(--text-primary)]">{wrk?.refCode ?? '—'} · {bkg?.refCode ?? ''}</div>
                        <div className="text-[11px] text-[var(--text-tertiary)]">{site?.customerName ?? ''}</div>
                      </td>
                      <td className="px-3.5 py-2.5 text-[var(--text-secondary)]">{d.disposalLocationLabel}</td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        {d.receiptReference ? (
                          <Badge tone="teal">{d.receiptReference}</Badge>
                        ) : (
                          <Badge tone="rose">MISSING</Badge>
                        )}
                      </td>
                      <td className="tabular-nums px-3.5 py-2.5 whitespace-nowrap text-[var(--text-primary)]">
                        {d.recordedQuantity} {d.quantityUnit}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-[var(--text-secondary)]">{formatDate(d.disposalDate)}</td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-[var(--text-secondary)]">{d.staffAlias}</td>
                      <td className="px-3.5 py-2.5">
                        <StatusBadge status={d.reviewStatus} />
                        {d.discrepancyNote && (
                          <div className="mt-0.5 max-w-[160px] truncate text-[10px] text-rose-700 dark:text-rose-400" title={d.discrepancyNote}>
                            {d.discrepancyNote}
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          {canCreate && (
                            <Button variant="ghost" size="sm" onClick={() => openEdit(d)}>Edit</Button>
                          )}
                          {canReview && d.receiptReference && d.reviewStatus !== 'reviewed' && (
                            <button
                              type="button"
                              onClick={() => reviewDisposalRecord(d.id, 'reviewed', 'Manually matched demo receipt.')}
                              title="Mark reviewed"
                              className="rounded p-1.5 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canArchive && (
                            <button
                              type="button"
                              onClick={() => archiveDisposalRecord(d.id, d.reviewStatus === 'archived')}
                              title={d.reviewStatus === 'archived' ? 'Restore' : 'Archive'}
                              className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                            >
                              {d.reviewStatus === 'archived' ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Update Disposal Record (${editing.refCode})` : 'Attach Disposal Receipt Reference'}
        subtitle="Fictional administrative documentation only — no regulatory certification implied."
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handleSubmit}>{editing ? 'Save Changes' : 'Save Record'}</Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Field label="Service Work Record" required error={formErrors.workRecordId} className="sm:col-span-2">
            <Select value={form.workRecordId} onChange={(e) => setForm({ ...form, workRecordId: e.target.value })} disabled={Boolean(editing)}>
              {branchWork.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.refCode} · {bookings.find((b) => b.id === w.bookingId)?.refCode ?? ''} ({w.enteredQuantity} {w.quantityUnit})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Disposal Location Label" required error={formErrors.disposalLocationLabel}>
            <Select value={form.disposalLocationLabel} onChange={(e) => setForm({ ...form, disposalLocationLabel: e.target.value })}>
              {settings.disposalLocations.map((loc) => <option key={loc} value={loc}>{loc}</option>)}
            </Select>
          </Field>
          <Field label="Receipt / Reference #" required error={formErrors.receiptReference}>
            <Input value={form.receiptReference} onChange={(e) => setForm({ ...form, receiptReference: e.target.value })} placeholder="e.g., RCP-DEMO-2610" />
          </Field>
          <Field label="Recorded Quantity" required error={formErrors.recordedQuantity}>
            <Input type="number" step="0.1" min="0.1" value={form.recordedQuantity} onChange={(e) => setForm({ ...form, recordedQuantity: Number(e.target.value) })} />
          </Field>
          <Field label="Unit" required error={formErrors.quantityUnit}>
            <Input value={form.quantityUnit} onChange={(e) => setForm({ ...form, quantityUnit: e.target.value })} />
          </Field>
          <Field label="Disposal Date" required error={formErrors.disposalDate}>
            <Input type="date" value={form.disposalDate} onChange={(e) => setForm({ ...form, disposalDate: e.target.value })} />
          </Field>
          <Field label="Staff Alias" required error={formErrors.staffAlias}>
            <Input value={form.staffAlias} onChange={(e) => setForm({ ...form, staffAlias: e.target.value })} />
          </Field>
          <Field label="Review Status" className="sm:col-span-2">
            <Select value={form.reviewStatus} onChange={(e) => setForm({ ...form, reviewStatus: e.target.value as DisposalReviewStatus })}>
              <option value="pending_review">Pending Review</option>
              {canReview && <option value="reviewed">Reviewed / Matched</option>}
              <option value="discrepancy">Discrepancy Flagged</option>
            </Select>
          </Field>
          <Field label="Discrepancy / Review Note" className="sm:col-span-2">
            <Textarea value={form.discrepancyNote} onChange={(e) => setForm({ ...form, discrepancyNote: e.target.value })} placeholder="Note any quantity mismatch or missing receipt details…" />
          </Field>
        </form>
      </Modal>
    </div>
  )
}
