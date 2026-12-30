import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Archive,
  CreditCard,
  Download,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  Undo2,
} from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import { hasPermission, PAYMENT_LABELS } from '@/domain/constants'
import type { InvoiceRecord, PaymentLabel } from '@/domain/types'
import { calculateInvoiceTotals, isInvoiceOverdue } from '@/domain/calculations'
import { paymentSchema } from '@/domain/validation'
import {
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
import { BrandLogo } from '@/components/BrandLogo'
import { formatCurrency, formatDate } from '@/utils/format'
import { exportToCSV, exportToPDF } from '@/utils/exporters'

export function InvoicesPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const invoices = useAppStore((s) => s.invoices)
  const workRecords = useAppStore((s) => s.workRecords)
  const bookings = useAppStore((s) => s.bookings)
  const settings = useAppStore((s) => s.settings)
  const activeBranchId = useAppStore((s) => s.activeBranchId)
  const activeRole = useAppStore((s) => s.activeRole)
  const generateInvoice = useAppStore((s) => s.generateInvoiceFromWorkRecord)
  const recordPayment = useAppStore((s) => s.recordPayment)
  const reverseInvoice = useAppStore((s) => s.reverseInvoice)
  const archiveInvoice = useAppStore((s) => s.archiveInvoice)
  const pushToast = useAppStore((s) => s.pushToast)

  const canCreate = hasPermission(activeRole, 'invoices', 'create')
  const canApprove = hasPermission(activeRole, 'invoices', 'approve')
  const canArchive = hasPermission(activeRole, 'invoices', 'archive')
  const canExport = hasPermission(activeRole, 'invoices', 'export')

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all_active')
  const [genOpen, setGenOpen] = useState(false)
  const [payTarget, setPayTarget] = useState<InvoiceRecord | null>(null)
  const [revTarget, setRevTarget] = useState<InvoiceRecord | null>(null)
  const [printTarget, setPrintTarget] = useState<InvoiceRecord | null>(null)

  const billableWorkRecords = useMemo(
    () =>
      workRecords.filter(
        (w) =>
          (activeBranchId === 'all' || w.branchId === activeBranchId) &&
          w.status !== 'archived' &&
          !invoices.some((i) => i.workRecordId === w.id && i.status !== 'void_reversed' && i.status !== 'archived')
      ),
    [workRecords, invoices, activeBranchId]
  )

  const [genForm, setGenForm] = useState({
    workRecordId: billableWorkRecords[0]?.id ?? '',
    extraLabel: '',
    extraAmount: 0,
    discountAmount: 0,
    depositApplied: 0,
    taxRatePercent: settings.defaultTaxRatePercent,
    notes: '',
  })

  const [payForm, setPayForm] = useState({
    amount: 0,
    method: 'UPI Demo' as PaymentLabel,
    reference: '',
    date: '2026-12-30',
    note: '',
  })
  const [revReason, setRevReason] = useState('')

  useEffect(() => {
    const wrkId = searchParams.get('workRecordId')
    if (wrkId && canCreate) {
      setGenForm((f) => ({ ...f, workRecordId: wrkId }))
      setGenOpen(true)
      setSearchParams({}, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return invoices.filter((i) => {
      if (activeBranchId !== 'all' && i.branchId !== activeBranchId) return false
      if (statusFilter === 'all_active' && i.status === 'archived') return false
      if (statusFilter === 'overdue' && !isInvoiceOverdue(i)) return false
      if (!['all', 'all_active', 'overdue'].includes(statusFilter) && i.status !== statusFilter) return false
      if (
        q &&
        !i.refCode.toLowerCase().includes(q) &&
        !i.customerName.toLowerCase().includes(q) &&
        !i.siteLabel.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [invoices, activeBranchId, statusFilter, search])

  const selectedWork = workRecords.find((w) => w.id === genForm.workRecordId)
  const selectedBooking = selectedWork ? bookings.find((b) => b.id === selectedWork.bookingId) : undefined
  const preview = useMemo(() => {
    if (!selectedWork || !selectedBooking) return null
    const extras =
      genForm.extraLabel.trim() && genForm.extraAmount > 0
        ? [{ id: 'prev', label: genForm.extraLabel.trim(), amount: genForm.extraAmount }]
        : []
    return calculateInvoiceTotals({
      agreedRate: selectedBooking.unitRate,
      billedQuantity: selectedWork.enteredQuantity,
      extras,
      discountAmount: genForm.discountAmount,
      depositApplied: genForm.depositApplied,
      taxRatePercent: genForm.taxRatePercent,
      paidAmount: 0,
    })
  }, [selectedWork, selectedBooking, genForm])

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault()
    const extras =
      genForm.extraLabel.trim() && genForm.extraAmount > 0
        ? [{ id: `ex-${Date.now()}`, label: genForm.extraLabel.trim(), amount: genForm.extraAmount }]
        : []
    const res = generateInvoice({
      workRecordId: genForm.workRecordId,
      extras,
      discountAmount: genForm.discountAmount,
      depositApplied: genForm.depositApplied,
      taxRatePercent: genForm.taxRatePercent,
      notes: genForm.notes,
    })
    if (!res.ok) {
      pushToast({ title: 'Could not generate invoice', description: res.error, type: 'error' })
      return
    }
    setGenOpen(false)
  }

  const handlePayment = (e: React.FormEvent) => {
    e.preventDefault()
    if (!payTarget) return
    const parsed = paymentSchema.safeParse(payForm)
    if (!parsed.success) {
      pushToast({ title: 'Validation error', description: parsed.error.issues[0]?.message, type: 'error' })
      return
    }
    const res = recordPayment(payTarget.id, parsed.data)
    if (!res.ok) {
      pushToast({ title: 'Payment rejected', description: res.error, type: 'error' })
      return
    }
    setPayTarget(null)
  }

  const handleReverse = () => {
    if (!revTarget) return
    const res = reverseInvoice(revTarget.id, revReason)
    if (!res.ok) {
      pushToast({ title: 'Reversal failed', description: res.error, type: 'error' })
      return
    }
    setRevTarget(null)
    setRevReason('')
  }

  const handleCSV = () => {
    exportToCSV(
      'leo-septicflow-invoices.csv',
      ['Invoice', 'Customer', 'Site', 'Issue Date', 'Due Date', 'Base', 'Extras', 'Tax', 'Total', 'Paid', 'Balance', 'Status'],
      filtered.map((i) => [
        i.refCode, i.customerName, i.siteLabel, i.issueDate, i.dueDate,
        i.baseAmount, i.extrasTotal, i.taxAmount, i.totalAmount, i.paidAmount, i.balanceAmount, i.status,
      ])
    )
    pushToast({ title: 'Invoices exported to CSV', type: 'success' })
  }

  const handlePDF = () => {
    exportToPDF({
      filename: 'leo-septicflow-invoices.pdf',
      title: 'Invoices & Billing Ledger',
      companyName: settings.companyName,
      subtitle: 'DEMO DOCUMENTS — Synthetic INR Billing Records',
      headers: ['Invoice', 'Customer', 'Issue Date', 'Total', 'Paid', 'Balance', 'Status'],
      rows: filtered.map((i) => [
        i.refCode,
        i.customerName,
        i.issueDate,
        formatCurrency(i.totalAmount, settings.currencySymbol),
        formatCurrency(i.paidAmount, settings.currencySymbol),
        formatCurrency(i.balanceAmount, settings.currencySymbol),
        i.status.toUpperCase(),
      ]),
      footerNote: settings.printFooterNote,
    })
  }

  const totals = useMemo(() => {
    const active = filtered.filter((i) => i.status !== 'void_reversed' && i.status !== 'archived')
    return {
      billed: active.reduce((s, i) => s + i.totalAmount, 0),
      collected: active.reduce((s, i) => s + i.paidAmount + i.depositApplied, 0),
      balance: active.reduce((s, i) => s + i.balanceAmount, 0),
    }
  }, [filtered])

  return (
    <div className="space-y-4">
      {/* Ledger Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-[var(--text-tertiary)]">Filtered Billed Total</div>
          <div className="tabular-nums mt-1 text-xl font-bold text-[var(--text-primary)]">{formatCurrency(totals.billed, settings.currencySymbol)}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-[var(--text-tertiary)]">Collected &amp; Deposits Applied</div>
          <div className="tabular-nums mt-1 text-xl font-bold text-emerald-700 dark:text-emerald-400">{formatCurrency(totals.collected, settings.currencySymbol)}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-[var(--text-tertiary)]">Outstanding Balance</div>
          <div className="tabular-nums mt-1 text-xl font-bold text-amber-700 dark:text-amber-400">{formatCurrency(totals.balance, settings.currencySymbol)}</div>
        </Card>
      </div>

      <Card className="p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-[var(--text-tertiary)]" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice ref or customer…" className="pl-8" />
            </div>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-auto min-w-[150px]" aria-label="Filter invoices">
              <option value="all_active">Active Ledger</option>
              <option value="posted">Posted</option>
              <option value="partially_paid">Partially Paid</option>
              <option value="paid">Paid</option>
              <option value="overdue">Overdue</option>
              <option value="void_reversed">Void / Reversed</option>
              <option value="all">All (incl. Archived)</option>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            {canExport && (
              <>
                <Button variant="outline" size="sm" onClick={handleCSV}><Download className="h-3.5 w-3.5" /> CSV</Button>
                <Button variant="outline" size="sm" onClick={handlePDF}><Printer className="h-3.5 w-3.5" /> PDF</Button>
              </>
            )}
            {canCreate && (
              <Button size="sm" onClick={() => {
                setGenForm((f) => ({ ...f, workRecordId: billableWorkRecords[0]?.id ?? '' }))
                setGenOpen(true)
              }}>
                <Plus className="h-3.5 w-3.5" /> Generate Demo Invoice
              </Button>
            )}
          </div>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Receipt className="h-5 w-5" />}
          title="No invoices match your filters"
          description="Generate a demo invoice from a completed service work record."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-color)] bg-[var(--bg-subtle)]/60 text-[11px] font-semibold text-[var(--text-secondary)] uppercase">
                <tr>
                  <th className="px-3.5 py-2.5">Invoice</th>
                  <th className="px-3.5 py-2.5">Customer &amp; Site</th>
                  <th className="px-3.5 py-2.5">Qty × Rate</th>
                  <th className="px-3.5 py-2.5 text-right">Total</th>
                  <th className="px-3.5 py-2.5 text-right">Paid</th>
                  <th className="px-3.5 py-2.5 text-right">Balance</th>
                  <th className="px-3.5 py-2.5">Due Date</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {filtered.map((i) => {
                  const overdue = isInvoiceOverdue(i)
                  return (
                    <tr key={i.id} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="px-3.5 py-2.5 font-semibold text-[var(--accent-text)] whitespace-nowrap">{i.refCode}</td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-medium text-[var(--text-primary)]">{i.customerName}</div>
                        <div className="text-[11px] text-[var(--text-tertiary)]">{i.siteLabel}</div>
                      </td>
                      <td className="tabular-nums px-3.5 py-2.5 whitespace-nowrap text-[var(--text-secondary)]">
                        {i.billedQuantity} × {formatCurrency(i.agreedRate, settings.currencySymbol)}
                      </td>
                      <td className="tabular-nums px-3.5 py-2.5 text-right font-semibold text-[var(--text-primary)] whitespace-nowrap">
                        {formatCurrency(i.totalAmount, settings.currencySymbol)}
                      </td>
                      <td className="tabular-nums px-3.5 py-2.5 text-right text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {formatCurrency(i.paidAmount + i.depositApplied, settings.currencySymbol)}
                      </td>
                      <td className="tabular-nums px-3.5 py-2.5 text-right font-semibold text-[var(--text-primary)] whitespace-nowrap">
                        {formatCurrency(i.balanceAmount, settings.currencySymbol)}
                      </td>
                      <td className={`px-3.5 py-2.5 whitespace-nowrap ${overdue ? 'font-semibold text-rose-700 dark:text-rose-400' : 'text-[var(--text-secondary)]'}`}>
                        {formatDate(i.dueDate)}
                      </td>
                      <td className="px-3.5 py-2.5"><StatusBadge status={overdue ? 'overdue' : i.status} /></td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" onClick={() => setPrintTarget(i)} title="Printable demo invoice" className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"><Printer className="h-3.5 w-3.5" /></button>
                          {canCreate && i.balanceAmount > 0 && i.status !== 'void_reversed' && i.status !== 'archived' && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayTarget(i)
                                setPayForm({
                                  amount: i.balanceAmount,
                                  method: 'UPI Demo',
                                  reference: `DEMO-PAY-${i.refCode.slice(-4)}`,
                                  date: '2026-12-30',
                                  note: '',
                                })
                              }}
                              title="Record local demo payment"
                              className="rounded p-1.5 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 cursor-pointer"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canApprove && i.status !== 'void_reversed' && i.status !== 'archived' && (
                            <button
                              type="button"
                              onClick={() => { setRevTarget(i); setRevReason('') }}
                              title="Void / reverse invoice"
                              className="rounded p-1.5 text-rose-700 hover:bg-rose-50 dark:text-rose-400 cursor-pointer"
                            >
                              <Undo2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canArchive && (
                            <button
                              type="button"
                              onClick={() => archiveInvoice(i.id, i.status === 'archived')}
                              title={i.status === 'archived' ? 'Restore' : 'Archive'}
                              className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                            >
                              {i.status === 'archived' ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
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

      {/* Generate Invoice Modal */}
      <Modal
        open={genOpen}
        onClose={() => setGenOpen(false)}
        title="Generate Demo Invoice from Work Record"
        subtitle="Uses booking rate snapshot + entered quantity. DEMO DOCUMENT — not a real tax invoice."
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setGenOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handleGenerate} disabled={!genForm.workRecordId}>Issue Demo Invoice</Button>
          </>
        }
      >
        {billableWorkRecords.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
            All active work records already have an invoice issued.
          </p>
        ) : (
          <form onSubmit={handleGenerate} className="space-y-4">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Field label="Service Work Record" required className="sm:col-span-2">
                <Select value={genForm.workRecordId} onChange={(e) => setGenForm({ ...genForm, workRecordId: e.target.value })}>
                  {billableWorkRecords.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.refCode} · {bookings.find((b) => b.id === w.bookingId)?.refCode ?? ''} ({w.enteredQuantity} {w.quantityUnit} · {w.status})
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Extra Charge Label (Optional)">
                <Input value={genForm.extraLabel} onChange={(e) => setGenForm({ ...genForm, extraLabel: e.target.value })} placeholder="e.g., Additional Hose Label" />
              </Field>
              <Field label={`Extra Amount (${settings.currencySymbol})`}>
                <Input type="number" min="0" value={genForm.extraAmount} onChange={(e) => setGenForm({ ...genForm, extraAmount: Number(e.target.value) })} />
              </Field>
              <Field label={`Discount (${settings.currencySymbol})`}>
                <Input type="number" min="0" value={genForm.discountAmount} onChange={(e) => setGenForm({ ...genForm, discountAmount: Number(e.target.value) })} />
              </Field>
              <Field label={`Deposit Applied (${settings.currencySymbol})`}>
                <Input type="number" min="0" value={genForm.depositApplied} onChange={(e) => setGenForm({ ...genForm, depositApplied: Number(e.target.value) })} />
              </Field>
              <Field label={`${settings.defaultTaxLabel} Rate %`}>
                <Input type="number" min="0" max="40" value={genForm.taxRatePercent} onChange={(e) => setGenForm({ ...genForm, taxRatePercent: Number(e.target.value) })} />
              </Field>
              <Field label="Notes">
                <Input value={genForm.notes} onChange={(e) => setGenForm({ ...genForm, notes: e.target.value })} placeholder="Demo billing note…" />
              </Field>
            </div>
            {preview && (
              <div className="rounded-xl border border-[var(--border-color)] bg-[var(--accent-soft)]/40 p-3.5 text-xs grid grid-cols-2 gap-2 sm:grid-cols-3">
                <div><span className="text-[var(--text-tertiary)]">Base:</span> <strong className="tabular-nums">{formatCurrency(preview.baseAmount, settings.currencySymbol)}</strong></div>
                <div><span className="text-[var(--text-tertiary)]">Extras:</span> <strong className="tabular-nums">{formatCurrency(preview.extrasTotal, settings.currencySymbol)}</strong></div>
                <div><span className="text-[var(--text-tertiary)]">Tax:</span> <strong className="tabular-nums">{formatCurrency(preview.taxAmount, settings.currencySymbol)}</strong></div>
                <div><span className="text-[var(--text-tertiary)]">Total:</span> <strong className="tabular-nums">{formatCurrency(preview.totalAmount, settings.currencySymbol)}</strong></div>
                <div className="col-span-2"><span className="text-[var(--text-tertiary)]">Balance Due:</span> <strong className="tabular-nums text-[var(--accent-text)]">{formatCurrency(preview.balanceAmount, settings.currencySymbol)}</strong></div>
              </div>
            )}
          </form>
        )}
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Record Local Payment · ${payTarget?.refCode ?? ''}`}
        subtitle={`Remaining balance: ${payTarget ? formatCurrency(payTarget.balanceAmount, settings.currencySymbol) : ''} (Demo only — no real gateway)`}
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setPayTarget(null)}>Cancel</Button>
            <Button size="sm" onClick={handlePayment}>Record Payment</Button>
          </>
        }
      >
        <form onSubmit={handlePayment} className="space-y-3">
          <Field label={`Amount (${settings.currencySymbol})`} required>
            <Input type="number" step="0.01" min="0.01" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })} />
          </Field>
          <Field label="Payment Label (Demo)" required>
            <Select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value as PaymentLabel })}>
              {PAYMENT_LABELS.map((m) => <option key={m} value={m}>{m}</option>)}
            </Select>
          </Field>
          <Field label="Reference #" required>
            <Input value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} />
          </Field>
          <Field label="Date" required>
            <Input type="date" value={payForm.date} onChange={(e) => setPayForm({ ...payForm, date: e.target.value })} />
          </Field>
        </form>
      </Modal>

      {/* Reverse Invoice Modal */}
      <Modal
        open={Boolean(revTarget)}
        onClose={() => setRevTarget(null)}
        title={`Void / Reverse ${revTarget?.refCode ?? ''}`}
        subtitle="Audit-safe reversal preserves history instead of deleting posted billing records."
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setRevTarget(null)}>Cancel</Button>
            <Button variant="danger" size="sm" onClick={handleReverse}>Confirm Reversal</Button>
          </>
        }
      >
        <Field label="Reversal Reason" required>
          <Textarea value={revReason} onChange={(e) => setRevReason(e.target.value)} placeholder="State why this demo invoice is being voided/reversed…" />
        </Field>
      </Modal>

      {/* Printable Demo Invoice Modal */}
      <Modal
        open={Boolean(printTarget)}
        onClose={() => setPrintTarget(null)}
        title={`Demo Invoice Preview · ${printTarget?.refCode ?? ''}`}
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setPrintTarget(null)}>Close</Button>
            <Button size="sm" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" /> Print Invoice</Button>
          </>
        }
      >
        {printTarget && (
          <div className="space-y-4 rounded-lg border border-[var(--border-color)] bg-white p-6 text-slate-900">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <BrandLogo />
                <div className="mt-2 text-xs text-slate-600">{settings.companyName}</div>
                <div className="text-[11px] text-slate-500">{settings.addressLabel}</div>
                <div className="text-[11px] text-slate-500">GSTIN: {settings.gstinDemoPlaceholder}</div>
              </div>
              <div className="text-right">
                <div className="inline-block rounded bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                  DEMO DOCUMENT — NOT A TAX INVOICE
                </div>
                <div className="mt-1 text-lg font-bold">{printTarget.refCode}</div>
                <div className="text-xs text-slate-500">Issue: {formatDate(printTarget.issueDate)}</div>
                <div className="text-xs text-slate-500">Due: {formatDate(printTarget.dueDate)}</div>
              </div>
            </div>
            <div className="text-xs">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">Billed To</div>
              <div className="mt-0.5 font-semibold">{printTarget.customerName}</div>
              <div className="text-slate-600">{printTarget.siteLabel}</div>
            </div>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-y border-slate-300 bg-slate-50 text-left">
                  <th className="py-2 px-2">Description</th>
                  <th className="py-2 px-2 text-right">Qty</th>
                  <th className="py-2 px-2 text-right">Rate</th>
                  <th className="py-2 px-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-slate-100">
                  <td className="py-2 px-2">Septic Service Record ({printTarget.chargeBasis})</td>
                  <td className="py-2 px-2 text-right">{printTarget.billedQuantity}</td>
                  <td className="py-2 px-2 text-right">{formatCurrency(printTarget.agreedRate, settings.currencySymbol)}</td>
                  <td className="py-2 px-2 text-right">{formatCurrency(printTarget.baseAmount, settings.currencySymbol)}</td>
                </tr>
                {printTarget.extras.map((ex) => (
                  <tr key={ex.id} className="border-b border-slate-100">
                    <td className="py-2 px-2">{ex.label}</td>
                    <td className="py-2 px-2 text-right">1</td>
                    <td className="py-2 px-2 text-right">{formatCurrency(ex.amount, settings.currencySymbol)}</td>
                    <td className="py-2 px-2 text-right">{formatCurrency(ex.amount, settings.currencySymbol)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="ml-auto max-w-xs space-y-1 text-xs">
              <div className="flex justify-between"><span>Discount</span><span>-{formatCurrency(printTarget.discountAmount, settings.currencySymbol)}</span></div>
              <div className="flex justify-between"><span>{printTarget.taxLabel} ({printTarget.taxRatePercent}%)</span><span>{formatCurrency(printTarget.taxAmount, settings.currencySymbol)}</span></div>
              <div className="flex justify-between border-t border-slate-300 pt-1 font-bold text-sm"><span>Total</span><span>{formatCurrency(printTarget.totalAmount, settings.currencySymbol)}</span></div>
              <div className="flex justify-between text-emerald-700"><span>Paid / Deposit</span><span>{formatCurrency(printTarget.paidAmount + printTarget.depositApplied, settings.currencySymbol)}</span></div>
              <div className="flex justify-between font-semibold"><span>Balance Due</span><span>{formatCurrency(printTarget.balanceAmount, settings.currencySymbol)}</span></div>
            </div>
            <p className="border-t border-slate-200 pt-3 text-[10px] text-slate-500">{settings.printFooterNote}</p>
          </div>
        )}
      </Modal>
    </div>
  )
}
