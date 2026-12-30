import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  Plus,
  Receipt,
  Truck,
  Wrench,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useAppStore } from '@/store/useAppStore'
import { computeDashboardMetrics } from '@/domain/calculations'
import { Badge, Button, Card, StatusBadge } from '@/components/ui/primitives'
import { formatCurrencyCompact, formatDate, formatTime } from '@/utils/format'

const CHART_COLORS = ['#0F5C5C', '#2A9D8F', '#D97706', '#BE123C', '#546166', '#3B82F6']

export function DashboardPage() {
  const navigate = useNavigate()
  const activeBranchId = useAppStore((s) => s.activeBranchId)
  const branches = useAppStore((s) => s.branches)
  const sites = useAppStore((s) => s.sites)
  const bookings = useAppStore((s) => s.bookings)
  const vehicles = useAppStore((s) => s.vehicles)
  const roster = useAppStore((s) => s.roster)
  const workRecords = useAppStore((s) => s.workRecords)
  const disposals = useAppStore((s) => s.disposals)
  const invoices = useAppStore((s) => s.invoices)
  const auditLogs = useAppStore((s) => s.auditLogs)
  const settings = useAppStore((s) => s.settings)

  const metrics = useMemo(
    () =>
      computeDashboardMetrics(
        { bookings, vehicles, roster, workRecords, disposals, invoices },
        activeBranchId
      ),
    [bookings, vehicles, roster, workRecords, disposals, invoices, activeBranchId]
  )

  const inBranch = <T extends { branchId: string }>(items: T[]) =>
    activeBranchId === 'all' ? items : items.filter((i) => i.branchId === activeBranchId)

  const branchBookings = inBranch(bookings).filter((b) => b.status !== 'archived')
  const branchRoster = inBranch(roster).filter((r) => r.status !== 'archived' && r.status !== 'cancelled')
  const branchVehicles = inBranch(vehicles)
  const branchWork = inBranch(workRecords).filter((w) => w.status !== 'archived')
  const branchDisposals = inBranch(disposals).filter((d) => d.reviewStatus !== 'archived')
  const branchInvoices = inBranch(invoices).filter((i) => i.status !== 'archived' && i.status !== 'void_reversed')
  const branchAudit = inBranch(auditLogs).slice(0, 6)

  const bookingStatusData = useMemo(() => {
    const counts = new Map<string, number>()
    for (const b of branchBookings) {
      counts.set(b.status, (counts.get(b.status) ?? 0) + 1)
    }
    return Array.from(counts.entries()).map(([name, value]) => ({
      name: name.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      value,
    }))
  }, [branchBookings])

  const branchRevenueData = useMemo(() => {
    const targetBranches =
      activeBranchId === 'all' ? branches : branches.filter((b) => b.id === activeBranchId)
    return targetBranches.map((br) => {
      const brInv = invoices.filter(
        (i) => i.branchId === br.id && i.status !== 'archived' && i.status !== 'void_reversed'
      )
      return {
        name: br.code,
        Billed: Math.round(brInv.reduce((s, i) => s + i.totalAmount, 0)),
        Collected: Math.round(brInv.reduce((s, i) => s + i.paidAmount + i.depositApplied, 0)),
      }
    })
  }, [branches, invoices, activeBranchId])

  // Service Documentation Timeline (most recent 6 completed jobs with end-to-end stage status)
  const documentationTimeline = useMemo(() => {
    return branchWork
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 6)
      .map((work) => {
        const booking = bookings.find((b) => b.id === work.bookingId)
        const site = booking ? sites.find((s) => s.id === booking.siteId) : undefined
        const disposal = branchDisposals.find((d) => d.workRecordId === work.id)
        const invoice = branchInvoices.find((i) => i.workRecordId === work.id)
        return { work, booking, site, disposal, invoice }
      })
  }, [branchWork, bookings, sites, branchDisposals, branchInvoices])

  // Vehicle Schedule strips for current roster
  const vehicleScheduleRows = useMemo(() => {
    return branchVehicles.map((v) => ({
      vehicle: v,
      entries: branchRoster
        .filter((r) => r.vehicleId === v.id)
        .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime())
        .slice(0, 3),
    }))
  }, [branchVehicles, branchRoster])

  const kpiCards = [
    {
      label: 'Active Bookings',
      value: metrics.activeBookings,
      sub: `${metrics.totalBookings} total · ${metrics.pendingQuotes} quote(s) pending`,
      icon: CalendarClock,
      tone: 'teal',
      to: '/bookings',
    },
    {
      label: 'Vehicle Availability',
      value: `${metrics.availableVehicles}/${metrics.totalVehicles}`,
      sub: `${metrics.maintenanceHoldVehicles} on maintenance hold`,
      icon: Truck,
      tone: 'emerald',
      to: '/roster',
    },
    {
      label: 'Completed Visits',
      value: metrics.completedVisits,
      sub: `${metrics.pendingWorkReviews} pending review · avg ${metrics.avgTurnaroundHours}h`,
      icon: ClipboardCheck,
      tone: 'teal',
      to: '/work-records',
    },
    {
      label: 'Disposal Documentation',
      value: `${metrics.disposalCompletenessPct}%`,
      sub: `${metrics.disposalLinked}/${metrics.disposalExpected} linked · ${metrics.disposalMissing} missing`,
      icon: FileCheck2,
      tone: metrics.disposalMissing > 0 ? 'amber' : 'emerald',
      to: '/disposal',
    },
    {
      label: 'Unpaid Invoices',
      value: formatCurrencyCompact(metrics.unpaidInvoicesTotal, settings.currencySymbol),
      sub: `${metrics.unpaidInvoicesCount} open · ${metrics.overdueInvoicesCount} overdue`,
      icon: Receipt,
      tone: metrics.overdueInvoicesCount > 0 ? 'rose' : 'amber',
      to: '/invoices',
    },
    {
      label: 'Active Exceptions',
      value: metrics.exceptionsCount,
      sub: 'Work flags, discrepancies & missing refs',
      icon: AlertTriangle,
      tone: metrics.exceptionsCount > 0 ? 'rose' : 'emerald',
      to: '/work-records',
    },
  ]

  return (
    <div className="space-y-5">
      {/* Compact Welcome & Quick Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-4 py-3 shadow-[var(--shadow-card)]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-[var(--text-primary)]">
              Daily Dispatch &amp; Documentation Control
            </span>
            <Badge tone="teal">Demo Mode</Badge>
          </div>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Administrative scheduling, vehicle roster, disposal receipt tracking &amp; billing ledger — synthetic data only.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => navigate('/bookings?action=new')}>
            <Plus className="h-3.5 w-3.5" /> New Booking
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate('/roster')}>
            <Truck className="h-3.5 w-3.5" /> Allocate Vehicle
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate('/work-records')}>
            <ClipboardCheck className="h-3.5 w-3.5" /> Log Work Record
          </Button>
          <Button size="sm" variant="secondary" onClick={() => navigate('/disposal')}>
            <FileCheck2 className="h-3.5 w-3.5" /> Attach Receipt
          </Button>
        </div>
      </div>

      {/* 6 Dynamic KPI Cards */}
      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
        {kpiCards.map((k) => {
          const Icon = k.icon
          return (
            <Link key={k.label} to={k.to} className="group block">
              <Card className="p-4 transition-colors group-hover:border-[var(--accent)]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-[var(--text-secondary)]">{k.label}</div>
                    <div className="tabular-nums mt-1.5 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                      {k.value}
                    </div>
                  </div>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]">
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                </div>
                <div className="mt-2.5 flex items-center justify-between text-[11px] text-[var(--text-tertiary)]">
                  <span>{k.sub}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent-text)]" />
                </div>
              </Card>
            </Link>
          )
        })}
      </section>

      {/* Hero Operational Surface: Vehicle Schedule & Service Documentation Timeline */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left: Vehicle Schedule Strip */}
        <Card className="flex flex-col p-4 xl:col-span-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Vehicle Schedule Overview
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Administrative allocation &amp; maintenance holds (demo only — no live tracking)
              </p>
            </div>
            <Link to="/roster" className="text-xs font-medium text-[var(--accent-text)] hover:underline">
              Open Roster →
            </Link>
          </div>
          <div className="divide-y divide-[var(--border-color)]">
            {vehicleScheduleRows.map(({ vehicle, entries }) => (
              <div key={vehicle.id} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center">
                <div className="w-44 shrink-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">{vehicle.code}</span>
                    <StatusBadge status={vehicle.status} />
                  </div>
                  <div className="truncate text-[11px] text-[var(--text-tertiary)]">{vehicle.label}</div>
                </div>
                <div className="flex flex-1 flex-wrap gap-1.5">
                  {entries.length === 0 ? (
                    <span className="text-[11px] text-[var(--text-tertiary)] italic">
                      No active schedule slots
                    </span>
                  ) : (
                    entries.map((e) => (
                      <Link
                        key={e.id}
                        to="/roster"
                        className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] transition-colors ${
                          e.maintenanceHold
                            ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200'
                            : e.status === 'in_service'
                            ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent-text)]'
                            : 'border-[var(--border-color)] bg-[var(--bg-subtle)]/60 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        {e.maintenanceHold ? (
                          <Wrench className="h-3 w-3 shrink-0" />
                        ) : (
                          <CalendarClock className="h-3 w-3 shrink-0" />
                        )}
                        <span className="font-medium">{e.refCode}</span>
                        <span className="opacity-75">
                          {formatDate(e.startTime).slice(0, 6)} · {formatTime(e.startTime)}
                        </span>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Right: Service Documentation Timeline */}
        <Card className="flex flex-col p-4 xl:col-span-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Service Documentation Timeline
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Stage-by-stage reconciliation: Booking → Work → Disposal Ref → Review → Billing
              </p>
            </div>
            <Link to="/work-records" className="text-xs font-medium text-[var(--accent-text)] hover:underline">
              All Records →
            </Link>
          </div>
          <div className="space-y-2.5">
            {documentationTimeline.map(({ work, booking, site, disposal, invoice }) => {
              const hasDisposal = Boolean(disposal && disposal.receiptReference.trim())
              const reviewed = work.status === 'reviewed'
              const billed = Boolean(invoice)
              return (
                <div
                  key={work.id}
                  className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)]/35 px-3 py-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {work.refCode}
                      </span>
                      <span className="mx-1.5 text-[var(--text-tertiary)]">·</span>
                      <span className="text-xs text-[var(--text-secondary)]">
                        {site?.customerName ?? booking?.refCode ?? 'Site'}
                      </span>
                    </div>
                    <StatusBadge status={work.exceptionStatus !== 'none' ? work.exceptionStatus : work.status} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
                    <StagePill label={booking?.refCode ?? 'Booked'} done />
                    <ArrowRight className="h-3 w-3 text-[var(--text-tertiary)]" />
                    <StagePill label="Work Logged" done />
                    <ArrowRight className="h-3 w-3 text-[var(--text-tertiary)]" />
                    <StagePill
                      label={hasDisposal ? disposal!.receiptReference : 'Receipt Missing'}
                      done={hasDisposal}
                      warn={!hasDisposal}
                    />
                    <ArrowRight className="h-3 w-3 text-[var(--text-tertiary)]" />
                    <StagePill label={reviewed ? 'Reviewed' : 'Review Pending'} done={reviewed} />
                    <ArrowRight className="h-3 w-3 text-[var(--text-tertiary)]" />
                    <StagePill label={billed ? invoice!.refCode : 'Not Billed'} done={billed} />
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Billed vs Collected by Hub ({settings.currencySymbol})
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Derived directly from active demo invoices (excludes void/reversed)
              </p>
            </div>
            <Link to="/reports" className="text-xs font-medium text-[var(--accent-text)] hover:underline">
              Report Centre →
            </Link>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={branchRevenueData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="Billed" fill="#0F5C5C" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Collected" fill="#2A9D8F" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4 lg:col-span-5">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Booking Status Distribution
            </h2>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Denominator: {branchBookings.length} non-archived booking(s)
            </p>
          </div>
          <div className="flex h-56 items-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={bookingStatusData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={78}
                  paddingAngle={2}
                >
                  {bookingStatusData.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </section>

      {/* Recent Activity Audit Feed */}
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Recent Local Activity Trail
          </h2>
          <Link to="/settings" className="text-xs font-medium text-[var(--accent-text)] hover:underline">
            View Full Audit Log →
          </Link>
        </div>
        <div className="divide-y divide-[var(--border-color)]">
          {branchAudit.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <Badge tone="teal">{a.entityRef}</Badge>
                <span className="truncate text-[var(--text-primary)]">{a.summary}</span>
              </div>
              <div className="shrink-0 text-[11px] text-[var(--text-tertiary)]">
                {a.actorRole.replace(/_/g, ' ')} · {formatDate(a.timestamp)} {formatTime(a.timestamp)}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}

function StagePill({ label, done, warn }: { label: string; done?: boolean; warn?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium ${
        warn
          ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
          : done
          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300'
          : 'border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-tertiary)]'
      }`}
    >
      {done && <CheckCircle2 className="h-2.5 w-2.5" />}
      {label}
    </span>
  )
}
