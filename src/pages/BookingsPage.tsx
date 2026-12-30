import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Archive,
  CalendarClock,
  Check,
  Copy,
  Download,
  Kanban,
  List,
  Plus,
  RotateCcw,
  Search,
  Truck,
  X,
} from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import { BOOKING_CATEGORIES, CHARGE_BASES, hasPermission } from '@/domain/constants'
import { calculateQuoteTotals } from '@/domain/calculations'
import type { BookingCategory, BookingEstimate, ChargeBasis, QuoteApprovalStatus } from '@/domain/types'
import { bookingSchema } from '@/domain/validation'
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
import { formatCurrency, formatDateTime, toDateTimeInputValue } from '@/utils/format'
import { exportToCSV } from '@/utils/exporters'

const KANBAN_COLUMNS = [
  { key: 'quote_draft', label: 'Quote Draft / Pending' },
  { key: 'confirmed', label: 'Confirmed (Ready)' },
  { key: 'allocated', label: 'Allocated / In Progress' },
  { key: 'completed', label: 'Completed' },
]

export function BookingsPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const bookings = useAppStore((s) => s.bookings)
  const sites = useAppStore((s) => s.sites)
  const branches = useAppStore((s) => s.branches)
  const rateCards = useAppStore((s) => s.rateCards)
  const settings = useAppStore((s) => s.settings)
  const activeBranchId = useAppStore((s) => s.activeBranchId)
  const activeRole = useAppStore((s) => s.activeRole)
  const createBooking = useAppStore((s) => s.createBooking)
  const approveQuote = useAppStore((s) => s.approveQuote)
  const cancelBooking = useAppStore((s) => s.cancelBooking)
  const duplicateBooking = useAppStore((s) => s.duplicateBooking)
  const archiveBooking = useAppStore((s) => s.archiveBooking)
  const pushToast = useAppStore((s) => s.pushToast)

  const canCreate = hasPermission(activeRole, 'bookings', 'create')
  const canApprove = hasPermission(activeRole, 'bookings', 'approve')
  const canArchive = hasPermission(activeRole, 'bookings', 'archive')
  const canExport = hasPermission(activeRole, 'bookings', 'export')

  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all_active')
  const [modalOpen, setModalOpen] = useState(false)
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})

  const defaultBranch = activeBranchId === 'all' ? branches[0]?.id ?? 'br-chn' : activeBranchId
  const [form, setForm] = useState({
    branchId: defaultBranch,
    siteId: sites.find((s) => s.status !== 'archived' && (activeBranchId === 'all' || s.branchId === activeBranchId))?.id ?? '',
    serviceCategory: 'Residential Tank Visit' as BookingCategory,
    chargeBasis: 'Per Load' as ChargeBasis,
    quantity: 1,
    unitRate: 2800,
    discountAmount: 0,
    taxRatePercent: settings.defaultTaxRatePercent,
    plannedStart: '2026-12-31T08:00',
    plannedEnd: '2026-12-31T10:30',
    quoteApproval: 'pending' as QuoteApprovalStatus,
    notes: '',
  })

  useEffect(() => {
    if (searchParams.get('action') === 'new' && canCreate) {
      openCreate()
      setSearchParams({}, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const branchSites = useMemo(
    () => sites.filter((s) => s.status !== 'archived' && (form.branchId ? s.branchId === form.branchId : true)),
    [sites, form.branchId]
  )

  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase()
    return bookings.filter((b) => {
      if (activeBranchId !== 'all' && b.branchId !== activeBranchId) return false
      if (statusFilter === 'all_active' && b.status === 'archived') return false
      if (statusFilter !== 'all' && statusFilter !== 'all_active' && b.status !== statusFilter) return false
      const site = sites.find((s) => s.id === b.siteId)
      if (
        q &&
        !b.refCode.toLowerCase().includes(q) &&
        !b.serviceCategory.toLowerCase().includes(q) &&
        !(site?.customerName.toLowerCase().includes(q) ?? false) &&
        !(site?.siteLabel.toLowerCase().includes(q) ?? false)
      ) {
        return false
      }
      return true
    })
  }, [bookings, sites, activeBranchId, statusFilter, search])

  const previewTotals = useMemo(
    () =>
      calculateQuoteTotals(
        Number(form.quantity) || 0,
        Number(form.unitRate) || 0,
        [],
        Number(form.discountAmount) || 0,
        Number(form.taxRatePercent) || 0
      ),
    [form.quantity, form.unitRate, form.discountAmount, form.taxRatePercent]
  )

  const openCreate = () => {
    const br = activeBranchId === 'all' ? branches[0]?.id ?? 'br-chn' : activeBranchId
    const firstSite = sites.find((s) => s.branchId === br && s.status !== 'archived')
    const defaultCard = rateCards.find((r) => r.serviceCategory === 'Residential Tank Visit')
    setFormErrors({})
    setForm({
      branchId: br,
      siteId: firstSite?.id ?? '',
      serviceCategory: 'Residential Tank Visit',
      chargeBasis: defaultCard?.chargeBasis ?? 'Per Load',
      quantity: 1,
      unitRate: defaultCard?.defaultRate ?? 2800,
      discountAmount: 0,
      taxRatePercent: defaultCard?.defaultTaxRate ?? settings.defaultTaxRatePercent,
      plannedStart: toDateTimeInputValue('2026-12-31T08:00:00.000Z'),
      plannedEnd: toDateTimeInputValue('2026-12-31T10:30:00.000Z'),
      quoteApproval: 'pending',
      notes: '',
    })
    setModalOpen(true)
  }

  const handleCategoryChange = (category: BookingCategory) => {
    const card = rateCards.find((r) => r.serviceCategory === category)
    setForm((f) => ({
      ...f,
      serviceCategory: category,
      chargeBasis: card?.chargeBasis ?? f.chargeBasis,
      unitRate: card?.defaultRate ?? f.unitRate,
      taxRatePercent: card?.defaultTaxRate ?? f.taxRatePercent,
    }))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = bookingSchema.safeParse(form)
    if (!parsed.success) {
      const errs: Record<string, string> = {}
      for (const issue of parsed.error.issues) errs[String(issue.path[0])] = issue.message
      setFormErrors(errs)
      return
    }
    const res = createBooking({
      branchId: parsed.data.branchId,
      siteId: parsed.data.siteId,
      serviceCategory: parsed.data.serviceCategory,
      chargeBasis: parsed.data.chargeBasis,
      quantity: parsed.data.quantity,
      unitRate: parsed.data.unitRate,
      discountAmount: parsed.data.discountAmount,
      taxRatePercent: parsed.data.taxRatePercent,
      lineItems: [
        {
          id: `li-${Date.now()}`,
          description: `${parsed.data.serviceCategory} (${parsed.data.chargeBasis})`,
          quantity: parsed.data.quantity,
          unit: parsed.data.chargeBasis,
          rate: parsed.data.unitRate,
        },
      ],
      plannedStart: new Date(parsed.data.plannedStart).toISOString(),
      plannedEnd: new Date(parsed.data.plannedEnd).toISOString(),
      quoteApproval: parsed.data.quoteApproval,
      status: parsed.data.quoteApproval === 'approved' ? 'confirmed' : 'quote_draft',
      notes: parsed.data.notes,
    })
    if (!res.ok) {
      pushToast({ title: 'Could not create booking', description: res.error, type: 'error' })
      return
    }
    setModalOpen(false)
  }

  const handleExport = () => {
    exportToCSV(
      'leo-septicflow-bookings.csv',
      ['Ref', 'Customer', 'Site', 'Category', 'Quantity', 'Basis', 'Unit Rate', 'Total Amount', 'Quote Approval', 'Status', 'Planned Start'],
      filteredBookings.map((b) => {
        const site = sites.find((s) => s.id === b.siteId)
        return [
          b.refCode,
          site?.customerName ?? '',
          site?.siteLabel ?? '',
          b.serviceCategory,
          b.quantity,
          b.chargeBasis,
          b.unitRate,
          b.totalAmount,
          b.quoteApproval,
          b.status,
          b.plannedStart,
        ]
      })
    )
    pushToast({ title: 'Bookings exported to CSV', type: 'success' })
  }

  const renderBookingRowActions = (b: BookingEstimate) => (
    <div className="flex items-center justify-end gap-1">
      {canApprove && b.quoteApproval === 'pending' && b.status !== 'archived' && (
        <>
          <button
            type="button"
            onClick={() => approveQuote(b.id, true)}
            title="Approve quote & confirm booking"
            className="rounded p-1.5 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/50 cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => approveQuote(b.id, false, 'Rejected during desk review')}
            title="Reject quote"
            className="rounded p-1.5 text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </>
      )}
      {b.status === 'confirmed' && (
        <button
          type="button"
          onClick={() => navigate(`/roster?bookingId=${b.id}`)}
          title="Allocate vehicle & crew"
          className="rounded p-1.5 text-[var(--accent-text)] hover:bg-[var(--accent-soft)] cursor-pointer"
        >
          <Truck className="h-3.5 w-3.5" />
        </button>
      )}
      {canCreate && (
        <button
          type="button"
          onClick={() => duplicateBooking(b.id)}
          title="Duplicate booking"
          className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
      )}
      {canApprove && ['quote_draft', 'confirmed', 'allocated'].includes(b.status) && (
        <button
          type="button"
          onClick={() => {
            const res = cancelBooking(b.id, 'Cancelled from booking desk')
            if (!res.ok) pushToast({ title: 'Blocked', description: res.error, type: 'error' })
          }}
          title="Cancel booking"
          className="rounded p-1.5 text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/50 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
      {canArchive && (
        <button
          type="button"
          onClick={() => archiveBooking(b.id, b.status === 'archived')}
          title={b.status === 'archived' ? 'Restore booking' : 'Archive booking'}
          className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
        >
          {b.status === 'archived' ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
        </button>
      )}
    </div>
  )

  return (
    <div className="space-y-4">
      <Card className="p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-[var(--text-tertiary)]" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search ref, customer, category…" className="pl-8" />
            </div>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-auto min-w-[150px]" aria-label="Filter bookings by status">
              <option value="all_active">Active Pipeline</option>
              <option value="all">All (incl. Archived)</option>
              <option value="quote_draft">Quote Draft</option>
              <option value="confirmed">Confirmed</option>
              <option value="allocated">Allocated</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="archived">Archived</option>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-[var(--border-color)] p-0.5">
              <button type="button" onClick={() => setViewMode('table')} aria-label="Table view" className={`rounded-md p-1.5 cursor-pointer ${viewMode === 'table' ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]' : 'text-[var(--text-tertiary)]'}`}>
                <List className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => setViewMode('kanban')} aria-label="Kanban view" className={`rounded-md p-1.5 cursor-pointer ${viewMode === 'kanban' ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]' : 'text-[var(--text-tertiary)]'}`}>
                <Kanban className="h-3.5 w-3.5" />
              </button>
            </div>
            {canExport && (
              <Button variant="outline" size="sm" onClick={handleExport}>
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
            )}
            {canCreate && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" /> New Estimate / Booking
              </Button>
            )}
          </div>
        </div>
      </Card>

      {filteredBookings.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="h-5 w-5" />}
          title="No bookings match your filters"
          description="Create an itemized estimate to start the service workflow."
          action={canCreate ? <Button size="sm" onClick={openCreate}>New Booking</Button> : undefined}
        />
      ) : viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-4">
          {KANBAN_COLUMNS.map((col) => {
            const items = filteredBookings.filter((b) =>
              col.key === 'allocated'
                ? b.status === 'allocated' || b.status === 'in_progress'
                : col.key === 'confirmed'
                ? b.status === 'confirmed' || b.status === 'quote_approved'
                : b.status === col.key
            )
            return (
              <div key={col.key} className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)]/50 p-3">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">{col.label}</span>
                  <Badge tone="teal">{items.length}</Badge>
                </div>
                <div className="space-y-2.5">
                  {items.map((b) => {
                    const site = sites.find((s) => s.id === b.siteId)
                    return (
                      <Card key={b.id} className="p-3">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[var(--accent-text)]">{b.refCode}</span>
                          <StatusBadge status={b.quoteApproval} />
                        </div>
                        <div className="mt-1 text-xs font-semibold text-[var(--text-primary)]">{site?.customerName ?? 'Site'}</div>
                        <div className="text-[11px] text-[var(--text-secondary)]">{b.serviceCategory}</div>
                        <div className="mt-2 flex items-center justify-between border-t border-[var(--border-color)] pt-2 text-[11px]">
                          <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                            {formatCurrency(b.totalAmount, settings.currencySymbol)}
                          </span>
                          <span className="text-[var(--text-tertiary)]">{b.plannedStart.slice(0, 10)}</span>
                        </div>
                        <div className="mt-1">{renderBookingRowActions(b)}</div>
                      </Card>
                    )
                  })}
                  {items.length === 0 && (
                    <div className="rounded-lg border border-dashed border-[var(--border-strong)] p-4 text-center text-[11px] text-[var(--text-tertiary)]">
                      Empty stage
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-color)] bg-[var(--bg-subtle)]/60 text-[11px] font-semibold text-[var(--text-secondary)] uppercase">
                <tr>
                  <th className="px-3.5 py-2.5">Ref</th>
                  <th className="px-3.5 py-2.5">Site &amp; Customer</th>
                  <th className="px-3.5 py-2.5">Category</th>
                  <th className="px-3.5 py-2.5">Qty / Basis</th>
                  <th className="px-3.5 py-2.5">Planned Start</th>
                  <th className="px-3.5 py-2.5 text-right">Amount</th>
                  <th className="px-3.5 py-2.5">Quote</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {filteredBookings.map((b) => {
                  const site = sites.find((s) => s.id === b.siteId)
                  return (
                    <tr key={b.id} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="px-3.5 py-2.5 font-semibold text-[var(--accent-text)] whitespace-nowrap">{b.refCode}</td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-medium text-[var(--text-primary)]">{site?.customerName ?? '—'}</div>
                        <div className="text-[11px] text-[var(--text-tertiary)]">{site?.siteLabel ?? ''}</div>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-[var(--text-secondary)]">{b.serviceCategory}</td>
                      <td className="tabular-nums px-3.5 py-2.5 whitespace-nowrap text-[var(--text-secondary)]">{b.quantity} × {b.chargeBasis}</td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-[var(--text-secondary)]">{formatDateTime(b.plannedStart)}</td>
                      <td className="tabular-nums px-3.5 py-2.5 text-right font-semibold text-[var(--text-primary)] whitespace-nowrap">
                        {formatCurrency(b.totalAmount, settings.currencySymbol)}
                      </td>
                      <td className="px-3.5 py-2.5"><StatusBadge status={b.quoteApproval} /></td>
                      <td className="px-3.5 py-2.5"><StatusBadge status={b.status} /></td>
                      <td className="px-3.5 py-2.5">{renderBookingRowActions(b)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* New Booking Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New Estimate / Service Booking"
        subtitle="Saved rate card populates defaults automatically. Demo figures only — no safety assessment."
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handleSubmit}>Save Booking</Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Branch / Hub" required error={formErrors.branchId}>
              <Select
                value={form.branchId}
                onChange={(e) => {
                  const br = e.target.value
                  const first = sites.find((s) => s.branchId === br && s.status !== 'archived')
                  setForm({ ...form, branchId: br, siteId: first?.id ?? '' })
                }}
              >
                {branches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
              </Select>
            </Field>
            <Field label="Service Site" required error={formErrors.siteId}>
              <Select value={form.siteId} onChange={(e) => setForm({ ...form, siteId: e.target.value })}>
                <option value="">Select site…</option>
                {branchSites.map((s) => (
                  <option key={s.id} value={s.id}>{s.refCode} · {s.customerName} — {s.siteLabel}</option>
                ))}
              </Select>
            </Field>
            <Field label="Service Category" required error={formErrors.serviceCategory}>
              <Select value={form.serviceCategory} onChange={(e) => handleCategoryChange(e.target.value as BookingCategory)}>
                {BOOKING_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
            <Field label="Charge Basis" required error={formErrors.chargeBasis}>
              <Select value={form.chargeBasis} onChange={(e) => setForm({ ...form, chargeBasis: e.target.value as ChargeBasis })}>
                {CHARGE_BASES.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
            <Field label="Entered Quantity" required error={formErrors.quantity}>
              <Input type="number" step="0.5" min="0.5" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} />
            </Field>
            <Field label={`Unit Rate (${settings.currencySymbol})`} required error={formErrors.unitRate}>
              <Input type="number" min="0" value={form.unitRate} onChange={(e) => setForm({ ...form, unitRate: Number(e.target.value) })} />
            </Field>
            <Field label="Planned Start" required error={formErrors.plannedStart}>
              <Input type="datetime-local" value={form.plannedStart} onChange={(e) => setForm({ ...form, plannedStart: e.target.value })} />
            </Field>
            <Field label="Planned End" required error={formErrors.plannedEnd}>
              <Input type="datetime-local" value={form.plannedEnd} onChange={(e) => setForm({ ...form, plannedEnd: e.target.value })} />
            </Field>
            <Field label={`Discount (${settings.currencySymbol})`} error={formErrors.discountAmount}>
              <Input type="number" min="0" value={form.discountAmount} onChange={(e) => setForm({ ...form, discountAmount: Number(e.target.value) })} />
            </Field>
            <Field label={`${settings.defaultTaxLabel} %`} error={formErrors.taxRatePercent}>
              <Input type="number" min="0" max="40" value={form.taxRatePercent} onChange={(e) => setForm({ ...form, taxRatePercent: Number(e.target.value) })} />
            </Field>
            <Field label="Quote Approval State" className="sm:col-span-2">
              <Select value={form.quoteApproval} onChange={(e) => setForm({ ...form, quoteApproval: e.target.value as QuoteApprovalStatus })}>
                <option value="draft">Draft</option>
                <option value="pending">Pending Approval</option>
                {canApprove && <option value="approved">Approved (Confirm Immediately)</option>}
              </Select>
            </Field>
            <Field label="Booking Notes" className="sm:col-span-2">
              <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional administrative scheduling notes…" />
            </Field>
          </div>

          {/* Calculation Preview */}
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--accent-soft)]/40 p-3.5 text-xs">
            <div className="mb-1.5 font-semibold text-[var(--accent-text)]">Estimate Calculation Preview</div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              <div><span className="text-[var(--text-tertiary)]">Subtotal:</span> <span className="tabular-nums font-medium">{formatCurrency(previewTotals.subtotal, settings.currencySymbol)}</span></div>
              <div><span className="text-[var(--text-tertiary)]">Taxable:</span> <span className="tabular-nums font-medium">{formatCurrency(previewTotals.taxableBase, settings.currencySymbol)}</span></div>
              <div><span className="text-[var(--text-tertiary)]">Tax ({form.taxRatePercent}%):</span> <span className="tabular-nums font-medium">{formatCurrency(previewTotals.taxAmount, settings.currencySymbol)}</span></div>
              <div><span className="text-[var(--text-tertiary)]">Total:</span> <span className="tabular-nums font-bold text-[var(--text-primary)]">{formatCurrency(previewTotals.totalAmount, settings.currencySymbol)}</span></div>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  )
}
