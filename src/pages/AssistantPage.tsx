import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bot, Send, ArrowRight, ShieldAlert } from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import { computeDashboardMetrics, isInvoiceOverdue } from '@/domain/calculations'
import { Badge, Button, Card, Input } from '@/components/ui/primitives'
import { formatCurrency } from '@/utils/format'

interface AssistantReply {
  id: string
  question: string
  summary: string
  appliedFilter: string
  items: { ref: string; detail: string; to: string }[]
  abstained?: boolean
}

const SUGGESTED_QUESTIONS = [
  'Which disposal receipts are missing or have discrepancies?',
  'Show overdue and unpaid demo invoices',
  'Which vehicles are available or on maintenance hold?',
  'Summarize active exceptions requiring supervisor review',
  'Give me a complete KPI snapshot for this hub',
]

export function AssistantPage() {
  const navigate = useNavigate()
  const activeBranchId = useAppStore((s) => s.activeBranchId)
  const branches = useAppStore((s) => s.branches)
  const bookings = useAppStore((s) => s.bookings)
  const vehicles = useAppStore((s) => s.vehicles)
  const roster = useAppStore((s) => s.roster)
  const workRecords = useAppStore((s) => s.workRecords)
  const disposals = useAppStore((s) => s.disposals)
  const invoices = useAppStore((s) => s.invoices)
  const settings = useAppStore((s) => s.settings)

  const [input, setInput] = useState('')
  const [replies, setReplies] = useState<AssistantReply[]>([])

  const branchLabel =
    activeBranchId === 'all'
      ? 'All Hubs (Combined)'
      : branches.find((b) => b.id === activeBranchId)?.name ?? activeBranchId

  const answerQuery = (rawQuestion: string) => {
    const q = rawQuestion.trim().toLowerCase()
    if (!q) return
    const inBranch = <T extends { branchId: string }>(arr: T[]) =>
      activeBranchId === 'all' ? arr : arr.filter((i) => i.branchId === activeBranchId)

    let reply: AssistantReply

    if (q.includes('disposal') || q.includes('receipt') || q.includes('missing')) {
      const work = inBranch(workRecords).filter((w) => w.status !== 'archived')
      const dsps = inBranch(disposals).filter((d) => d.reviewStatus !== 'archived')
      const missing = work.filter(
        (w) => !dsps.some((d) => d.workRecordId === w.id && d.receiptReference.trim().length > 0)
      )
      const disc = dsps.filter((d) => d.reviewStatus === 'discrepancy')
      reply = {
        id: String(Date.now()),
        question: rawQuestion,
        appliedFilter: `Scope: ${branchLabel} · Modules: Work Records & Disposal Docs`,
        summary: `Found ${missing.length} work record(s) missing a receipt reference and ${disc.length} disposal record(s) flagged with a discrepancy.`,
        items: [
          ...missing.map((w) => ({ ref: w.refCode, detail: 'Missing manual disposal receipt reference', to: '/disposal' })),
          ...disc.map((d) => ({ ref: d.refCode, detail: d.discrepancyNote || 'Discrepancy flagged', to: '/disposal' })),
        ],
      }
    } else if (q.includes('invoice') || q.includes('unpaid') || q.includes('overdue') || q.includes('bill')) {
      const invs = inBranch(invoices).filter((i) => i.status !== 'archived' && i.status !== 'void_reversed' && i.balanceAmount > 0)
      const overdue = invs.filter((i) => isInvoiceOverdue(i))
      const total = invs.reduce((s, i) => s + i.balanceAmount, 0)
      reply = {
        id: String(Date.now()),
        question: rawQuestion,
        appliedFilter: `Scope: ${branchLabel} · Filter: balanceAmount > 0 (excl. void/archived)`,
        summary: `There are ${invs.length} open demo invoice(s) totalling ${formatCurrency(total, settings.currencySymbol)}, of which ${overdue.length} are overdue.`,
        items: invs.map((i) => ({
          ref: i.refCode,
          detail: `${i.customerName} — Balance ${formatCurrency(i.balanceAmount, settings.currencySymbol)}${isInvoiceOverdue(i) ? ' (OVERDUE)' : ''}`,
          to: '/invoices',
        })),
      }
    } else if (q.includes('vehicle') || q.includes('hold') || q.includes('available') || q.includes('roster')) {
      const vehs = inBranch(vehicles)
      const avail = vehs.filter((v) => v.status === 'available').length
      const holds = vehs.filter((v) => v.status === 'maintenance_hold').length
      reply = {
        id: String(Date.now()),
        question: rawQuestion,
        appliedFilter: `Scope: ${branchLabel} · Module: Vehicles`,
        summary: `${avail} of ${vehs.length} vehicle unit(s) are currently marked available. ${holds} unit(s) are on administrative maintenance hold.`,
        items: vehs.map((v) => ({
          ref: v.code,
          detail: `${v.label} — Status: ${v.status.replace(/_/g, ' ')}`,
          to: '/roster',
        })),
      }
    } else if (q.includes('exception') || q.includes('review') || q.includes('pending')) {
      const exWork = inBranch(workRecords).filter((w) => w.status !== 'archived' && (w.exceptionStatus !== 'none' || w.status === 'pending_review'))
      const pendingQuotes = inBranch(bookings).filter((b) => b.status !== 'archived' && b.quoteApproval === 'pending')
      reply = {
        id: String(Date.now()),
        question: rawQuestion,
        appliedFilter: `Scope: ${branchLabel} · Modules: Bookings & Work Records`,
        summary: `Found ${exWork.length} work record(s) with exceptions or pending supervisor review, plus ${pendingQuotes.length} pending quote(s).`,
        items: [
          ...exWork.map((w) => ({ ref: w.refCode, detail: `Status: ${w.status} · Exception: ${w.exceptionStatus}`, to: '/work-records' })),
          ...pendingQuotes.map((b) => ({ ref: b.refCode, detail: `Pending quote approval (${b.serviceCategory})`, to: '/bookings' })),
        ],
      }
    } else if (q.includes('kpi') || q.includes('snapshot') || q.includes('summary') || q.includes('overview')) {
      const m = computeDashboardMetrics({ bookings, vehicles, roster, workRecords, disposals, invoices }, activeBranchId)
      reply = {
        id: String(Date.now()),
        question: rawQuestion,
        appliedFilter: `Scope: ${branchLabel} · Central Dashboard Selectors`,
        summary: `Active bookings: ${m.activeBookings}/${m.totalBookings}. Vehicles available: ${m.availableVehicles}/${m.totalVehicles}. Completed visits: ${m.completedVisits}. Disposal completeness: ${m.disposalCompletenessPct}% (${m.disposalMissing} missing). Unpaid invoices: ${formatCurrency(m.unpaidInvoicesTotal, settings.currencySymbol)}.`,
        items: [
          { ref: 'DASH', detail: 'Open live Operations Dashboard', to: '/' },
          { ref: 'REPT', detail: 'Open Report Centre for exports', to: '/reports' },
        ],
      }
    } else {
      reply = {
        id: String(Date.now()),
        question: rawQuestion,
        appliedFilter: `Scope: ${branchLabel} · Rule-based keyword matcher`,
        summary: 'I cannot answer that question from the supported local rule set. I only query stored demo bookings, vehicles, work records, disposal docs, and invoices—no external AI, predictions, or safety advice.',
        items: [],
        abstained: true,
      }
    }

    setReplies((prev) => [reply, ...prev])
    setInput('')
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--accent-soft)]/50 px-4 py-3 text-xs">
        <div className="flex items-center gap-2 text-[var(--accent-text)] font-medium">
          <Bot className="h-4 w-4 shrink-0" />
          <span>Simulated local assistant — no external AI</span>
        </div>
        <span className="text-[11px] text-[var(--text-secondary)]">
          Rule-based queries over local demo records ({branchLabel}).
        </span>
      </div>

      <Card className="p-4 space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            answerQuery(input)
          }}
          className="flex gap-2"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about missing disposal receipts, overdue invoices, vehicles, or exceptions…"
          />
          <Button type="submit" size="md">
            <Send className="h-4 w-4" /> Ask
          </Button>
        </form>
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => answerQuery(q)}
              className="rounded-full border border-[var(--border-color)] bg-[var(--bg-subtle)]/70 px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent-text)] cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>
      </Card>

      <div className="space-y-3">
        {replies.length === 0 ? (
          <Card className="p-8 text-center text-xs text-[var(--text-tertiary)]">
            <ShieldAlert className="mx-auto mb-2 h-6 w-6 opacity-60" />
            Select a suggested question above or type a keyword (e.g., “disposal”, “invoices”, “vehicles”, “exceptions”).
          </Card>
        ) : (
          replies.map((r) => (
            <Card key={r.id} className="p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)]">Q: {r.question}</span>
                <Badge tone={r.abstained ? 'amber' : 'teal'}>{r.abstained ? 'Abstained' : 'Verified Local Count'}</Badge>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">{r.summary}</p>
              <div className="text-[10px] text-[var(--text-tertiary)]">Filter logic: {r.appliedFilter}</div>
              {r.items.length > 0 && (
                <div className="grid grid-cols-1 gap-1.5 pt-1 sm:grid-cols-2">
                  {r.items.map((item) => (
                    <button
                      key={`${r.id}-${item.ref}`}
                      type="button"
                      onClick={() => navigate(item.to)}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)]/40 px-3 py-2 text-left text-[11px] hover:border-[var(--accent)] cursor-pointer"
                    >
                      <span className="min-w-0 truncate">
                        <strong className="text-[var(--accent-text)]">{item.ref}</strong> · {item.detail}
                      </span>
                      <ArrowRight className="h-3 w-3 shrink-0 text-[var(--text-tertiary)]" />
                    </button>
                  ))}
                </div>
              )}
            </Card>
          ))
        )}
      </div>
    </div>
  )
}
