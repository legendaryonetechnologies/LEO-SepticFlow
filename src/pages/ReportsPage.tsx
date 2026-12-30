import { useMemo, useState } from 'react'
import { Download, FileSpreadsheet, Printer } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useAppStore } from '@/store/useAppStore'
import { calculateHoursBetween, isInvoiceOverdue } from '@/domain/calculations'
import { hasPermission } from '@/domain/constants'
import { Badge, Button, Card, Input, StatusBadge } from '@/components/ui/primitives'
import { formatCurrency, formatDate } from '@/utils/format'
import { exportToCSV, exportToExcel, exportToPDF } from '@/utils/exporters'

type ReportTab = 'operations' | 'disposal' | 'vehicles' | 'financial'

export function ReportsPage() {
  const activeBranchId = useAppStore((s) => s.activeBranchId)
  const activeRole = useAppStore((s) => s.activeRole)
  const branches = useAppStore((s) => s.branches)
  const bookings = useAppStore((s) => s.bookings)
  const vehicles = useAppStore((s) => s.vehicles)
  const roster = useAppStore((s) => s.roster)
  const workRecords = useAppStore((s) => s.workRecords)
  const disposals = useAppStore((s) => s.disposals)
  const invoices = useAppStore((s) => s.invoices)
  const sites = useAppStore((s) => s.sites)
  const settings = useAppStore((s) => s.settings)
  const pushToast = useAppStore((s) => s.pushToast)

  const canExport = hasPermission(activeRole, 'reports', 'export')

  const [tab, setTab] = useState<ReportTab>('operations')
  const [dateFrom, setDateFrom] = useState('2026-12-01')
  const [dateTo, setDateTo] = useState('2027-01-31')

  const inScope = <T extends { branchId: string }>(items: T[], dateFn: (item: T) => string) =>
    items.filter((i) => {
      if (activeBranchId !== 'all' && i.branchId !== activeBranchId) return false
      const d = dateFn(i).slice(0, 10)
      if (dateFrom && d < dateFrom) return false
      if (dateTo && d > dateTo) return false
      return true
    })

  const scopedBookings = useMemo(() => inScope(bookings, (b) => b.plannedStart).filter((b) => b.status !== 'archived'), [bookings, activeBranchId, dateFrom, dateTo])
  const scopedWork = useMemo(() => inScope(workRecords, (w) => w.actualStart).filter((w) => w.status !== 'archived'), [workRecords, activeBranchId, dateFrom, dateTo])
  const scopedDisposals = useMemo(() => inScope(disposals, (d) => d.disposalDate).filter((d) => d.reviewStatus !== 'archived'), [disposals, activeBranchId, dateFrom, dateTo])
  const scopedInvoices = useMemo(() => inScope(invoices, (i) => i.issueDate).filter((i) => i.status !== 'archived' && i.status !== 'void_reversed'), [invoices, activeBranchId, dateFrom, dateTo])
  const scopedRoster = useMemo(() => inScope(roster, (r) => r.startTime).filter((r) => r.status !== 'archived' && r.status !== 'cancelled'), [roster, activeBranchId, dateFrom, dateTo])
  const scopedVehicles = useMemo(() => (activeBranchId === 'all' ? vehicles : vehicles.filter((v) => v.branchId === activeBranchId)), [vehicles, activeBranchId])

  const getExportPayload = () => {
    if (tab === 'operations') {
      return {
        title: 'Operational Performance Report',
        headers: ['Booking', 'Customer', 'Category', 'Hub', 'Planned Date', 'Status', 'Total Amount'],
        rows: scopedBookings.map((b) => [
          b.refCode,
          sites.find((s) => s.id === b.siteId)?.customerName ?? '',
          b.serviceCategory,
          branches.find((br) => br.id === b.branchId)?.code ?? '',
          b.plannedStart.slice(0, 10),
          b.status,
          b.totalAmount,
        ]),
      }
    }
    if (tab === 'disposal') {
      return {
        title: 'Disposal Documentation Completeness Report',
        headers: ['Work Ref', 'Disposal Ref', 'Receipt Ref', 'Location Label', 'Qty', 'Date', 'Status'],
        rows: scopedWork.map((w) => {
          const d = disposals.find((x) => x.workRecordId === w.id && x.reviewStatus !== 'archived')
          return [
            w.refCode,
            d?.refCode ?? '—',
            d?.receiptReference || 'MISSING',
            d?.disposalLocationLabel ?? '—',
            d ? `${d.recordedQuantity} ${d.quantityUnit}` : '—',
            d?.disposalDate ?? '—',
            d?.reviewStatus ?? 'missing',
          ]
        }),
      }
    }
    if (tab === 'vehicles') {
      return {
        title: 'Vehicle Utilization & Scheduled Hours Report',
        headers: ['Vehicle Code', 'Label', 'Hub', 'Status', 'Entries', 'Scheduled Hours'],
        rows: scopedVehicles.map((v) => {
          const entries = scopedRoster.filter((r) => r.vehicleId === v.id)
          const hours = entries.reduce((s, e) => s + e.scheduledHours, 0)
          return [v.code, v.label, branches.find((b) => b.id === v.branchId)?.code ?? '', v.status, entries.length, hours]
        }),
      }
    }
    return {
      title: 'Financial & Receivables Report',
      headers: ['Invoice', 'Customer', 'Issue Date', 'Due Date', 'Total', 'Paid/Deposit', 'Balance', 'Status'],
      rows: scopedInvoices.map((i) => [
        i.refCode,
        i.customerName,
        i.issueDate,
        i.dueDate,
        i.totalAmount,
        i.paidAmount + i.depositApplied,
        i.balanceAmount,
        isInvoiceOverdue(i) ? 'overdue' : i.status,
      ]),
    }
  }

  const handleCSV = () => {
    const p = getExportPayload()
    exportToCSV(`leo-septicflow-${tab}-report.csv`, p.headers, p.rows)
    pushToast({ title: 'Report exported to CSV', type: 'success' })
  }

  const handleExcel = () => {
    const p = getExportPayload()
    exportToExcel(`leo-septicflow-${tab}-report.xlsx`, p.title, p.headers, p.rows)
    pushToast({ title: 'Report exported to Excel', type: 'success' })
  }

  const handlePDF = () => {
    const p = getExportPayload()
    exportToPDF({
      filename: `leo-septicflow-${tab}-report.pdf`,
      title: p.title,
      companyName: settings.companyName,
      subtitle: `Period: ${dateFrom} to ${dateTo} · Demo Export`,
      headers: p.headers,
      rows: p.rows,
      footerNote: settings.printFooterNote,
    })
  }

  const chartData = useMemo((): Record<string, string | number>[] => {
    if (tab === 'vehicles') {
      return scopedVehicles.map((v) => ({
        name: v.code,
        Hours: scopedRoster.filter((r) => r.vehicleId === v.id).reduce((s, e) => s + e.scheduledHours, 0),
      }))
    }
    if (tab === 'financial') {
      return scopedInvoices.map((i) => ({
        name: i.refCode,
        Total: i.totalAmount,
        Balance: i.balanceAmount,
      }))
    }
    if (tab === 'disposal') {
      const counts = { Reviewed: 0, Pending: 0, Discrepancy: 0, Missing: 0 }
      for (const w of scopedWork) {
        const d = scopedDisposals.find((x) => x.workRecordId === w.id)
        if (!d || !d.receiptReference) counts.Missing += 1
        else if (d.reviewStatus === 'reviewed') counts.Reviewed += 1
        else if (d.reviewStatus === 'discrepancy') counts.Discrepancy += 1
        else counts.Pending += 1
      }
      return Object.entries(counts).map(([name, Count]) => ({ name, Count }))
    }
    const counts = new Map<string, number>()
    for (const b of scopedBookings) {
      counts.set(b.status, (counts.get(b.status) ?? 0) + 1)
    }
    return Array.from(counts.entries()).map(([name, Count]) => ({ name, Count }))
  }, [tab, scopedVehicles, scopedRoster, scopedInvoices, scopedWork, scopedDisposals, scopedBookings])

  const avgTurnaround = useMemo(() => {
    const hrs = scopedWork.map((w) => calculateHoursBetween(w.actualStart, w.actualEnd)).filter((h) => h > 0)
    return hrs.length > 0 ? (hrs.reduce((a, b) => a + b, 0) / hrs.length).toFixed(2) : '0.00'
  }, [scopedWork])

  const payload = getExportPayload()

  return (
    <div className="space-y-4">
      <Card className="p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {([
              ['operations', 'Operational'],
              ['disposal', 'Disposal Docs'],
              ['vehicles', 'Vehicle Hours'],
              ['financial', 'Billing & Aging'],
            ] as [ReportTab, string][]).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  tab === key
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-8 w-36 text-xs" aria-label="From date" />
            <span className="text-xs text-[var(--text-tertiary)]">to</span>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-8 w-36 text-xs" aria-label="To date" />
            {canExport && (
              <>
                <Button variant="outline" size="sm" onClick={handleCSV}><Download className="h-3.5 w-3.5" /> CSV</Button>
                <Button variant="outline" size="sm" onClick={handleExcel}><FileSpreadsheet className="h-3.5 w-3.5" /> Excel</Button>
                <Button variant="outline" size="sm" onClick={handlePDF}><Printer className="h-3.5 w-3.5" /> PDF</Button>
              </>
            )}
          </div>
        </div>
      </Card>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-3.5">
          <div className="text-[11px] text-[var(--text-tertiary)]">Scoped Bookings</div>
          <div className="tabular-nums text-xl font-bold text-[var(--text-primary)]">{scopedBookings.length}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-[var(--text-tertiary)]">Avg Recorded Turnaround</div>
          <div className="tabular-nums text-xl font-bold text-[var(--text-primary)]">{avgTurnaround} hrs</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-[var(--text-tertiary)]">Total Billed (Scope)</div>
          <div className="tabular-nums text-xl font-bold text-[var(--accent-text)]">
            {formatCurrency(scopedInvoices.reduce((s, i) => s + i.totalAmount, 0), settings.currencySymbol)}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-[var(--text-tertiary)]">Outstanding Balance</div>
          <div className="tabular-nums text-xl font-bold text-amber-700 dark:text-amber-400">
            {formatCurrency(scopedInvoices.reduce((s, i) => s + i.balanceAmount, 0), settings.currencySymbol)}
          </div>
        </Card>
      </div>

      {/* Chart */}
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">{payload.title}</h2>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Figures strictly match exported rows below ({formatDate(dateFrom)} – {formatDate(dateTo)})
            </p>
          </div>
          <Badge tone="teal">{payload.rows.length} rows</Badge>
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
              <Tooltip contentStyle={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-color)', borderRadius: 8, fontSize: 12 }} />
              {tab === 'vehicles' && <Bar dataKey="Hours" fill="#0F5C5C" radius={[4, 4, 0, 0]} />}
              {tab === 'financial' && (
                <>
                  <Bar dataKey="Total" fill="#0F5C5C" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Balance" fill="#D97706" radius={[4, 4, 0, 0]} />
                </>
              )}
              {(tab === 'operations' || tab === 'disposal') && <Bar dataKey="Count" fill="#2A9D8F" radius={[4, 4, 0, 0]} />}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Underlying Rows Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-color)] bg-[var(--bg-subtle)]/60 text-[11px] font-semibold text-[var(--text-secondary)] uppercase">
              <tr>
                {payload.headers.map((h) => <th key={h} className="px-3.5 py-2.5">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {payload.rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-[var(--bg-subtle)]/40">
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-3.5 py-2.5 text-[var(--text-primary)] whitespace-nowrap">
                      {ci === row.length - 1 && typeof cell === 'string' && !/^\d/.test(cell) ? (
                        <StatusBadge status={cell} />
                      ) : (
                        String(cell)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
