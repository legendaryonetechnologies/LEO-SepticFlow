import { useRef, useState } from 'react'
import {
  Database,
  Download,
  RotateCcw,
  Save,
  Shield,
  Upload,
} from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import { ROLE_LIST, hasPermission } from '@/domain/constants'
import { Badge, Button, Card, Field, Input, Select, Textarea } from '@/components/ui/primitives'
import { Modal } from '@/components/ui/overlays'
import { exportJSONBackup } from '@/utils/exporters'
import { formatDateTime } from '@/utils/format'
import type { SiteRequestType } from '@/domain/types'

type SettingsTab = 'profile' | 'branches' | 'roles' | 'rates' | 'data' | 'audit'

export function SettingsPage() {
  const settings = useAppStore((s) => s.settings)
  const branches = useAppStore((s) => s.branches)
  const rateCards = useAppStore((s) => s.rateCards)
  const auditLogs = useAppStore((s) => s.auditLogs)
  const activeRole = useAppStore((s) => s.activeRole)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const upsertRateCard = useAppStore((s) => s.upsertRateCard)
  const bulkImportSites = useAppStore((s) => s.bulkImportSites)
  const getSnapshot = useAppStore((s) => s.getSnapshot)
  const restoreFromBackup = useAppStore((s) => s.restoreFromBackup)
  const resetDemoData = useAppStore((s) => s.resetDemoData)
  const pushToast = useAppStore((s) => s.pushToast)

  const canConfigure = hasPermission(activeRole, 'settings', 'configure')
  const [tab, setTab] = useState<SettingsTab>('profile')
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false)
  const [csvPreview, setCsvPreview] = useState<{ customerName: string; siteLabel: string; contactAlias: string; accessWindow: string; valid: boolean; reason?: string }[]>([])
  const fileRef = useRef<HTMLInputElement>(null)
  const csvRef = useRef<HTMLInputElement>(null)

  const [profileForm, setProfileForm] = useState({
    companyName: settings.companyName,
    addressLabel: settings.addressLabel,
    gstinDemoPlaceholder: settings.gstinDemoPlaceholder,
    currencySymbol: settings.currencySymbol,
    defaultTaxLabel: settings.defaultTaxLabel,
    defaultTaxRatePercent: settings.defaultTaxRatePercent,
    invoiceDueDays: settings.invoiceDueDays,
    workingHoursLabel: settings.workingHoursLabel,
    printFooterNote: settings.printFooterNote,
  })

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault()
    updateSettings(profileForm)
  }

  const handleBackupDownload = () => {
    exportJSONBackup(getSnapshot(), `leo-septicflow-backup-${new Date().toISOString().slice(0, 10)}.json`)
    pushToast({ title: 'JSON backup downloaded', type: 'success' })
  }

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const parsed = JSON.parse(text)
      const res = restoreFromBackup(parsed)
      if (!res.ok) {
        pushToast({ title: 'Restore failed safely (no data overwritten)', description: res.error, type: 'error' })
      }
    } catch {
      pushToast({ title: 'Invalid JSON file', description: 'Backup was rejected; current data is untouched.', type: 'error' })
    }
    e.target.value = ''
  }

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const text = await file.text()
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0)
    if (lines.length < 2) {
      pushToast({ title: 'CSV has no data rows', type: 'warning' })
      return
    }
    const rows = lines.slice(1).map((line) => {
      const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
      const customerName = cols[0] ?? ''
      const siteLabel = cols[1] ?? ''
      const contactAlias = cols[2] ?? ''
      const accessWindow = cols[3] ?? '07:00–11:00 AM'
      const valid = customerName.length >= 2 && siteLabel.length >= 2 && contactAlias.length >= 3
      return {
        customerName,
        siteLabel,
        contactAlias,
        accessWindow,
        valid,
        reason: valid ? undefined : 'Requires Customer, Site Label, and Contact Alias',
      }
    })
    setCsvPreview(rows)
    e.target.value = ''
  }

  const commitCsvImport = () => {
    const validRows = csvPreview.filter((r) => r.valid)
    if (validRows.length === 0) return
    bulkImportSites(
      validRows.map((r) => ({
        branchId: branches[0]?.id ?? 'br-chn',
        customerName: r.customerName,
        siteLabel: r.siteLabel,
        requestType: 'Routine Cleaning' as SiteRequestType,
        contactAlias: r.contactAlias,
        accessWindow: r.accessWindow,
        capacityBand: '6,000 L (Label)',
        serviceNotes: 'Imported via CSV',
        status: 'active',
      }))
    )
    setCsvPreview([])
  }

  return (
    <div className="space-y-4">
      <Card className="p-2">
        <div className="flex flex-wrap gap-1.5">
          {([
            ['profile', 'Brand & Billing Profile'],
            ['branches', 'Branches / Hubs'],
            ['roles', 'Demo Roles Matrix'],
            ['rates', 'Rate Cards'],
            ['data', 'Import, Backup & Reset'],
            ['audit', 'Audit Log'],
          ] as [SettingsTab, string][]).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                tab === key
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </Card>

      {tab === 'profile' && (
        <Card className="p-5">
          <form onSubmit={handleSaveProfile} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Company Name (Reflected on Prints)" required>
              <Input value={profileForm.companyName} onChange={(e) => setProfileForm({ ...profileForm, companyName: e.target.value })} disabled={!canConfigure} />
            </Field>
            <Field label="GSTIN Demo Placeholder">
              <Input value={profileForm.gstinDemoPlaceholder} onChange={(e) => setProfileForm({ ...profileForm, gstinDemoPlaceholder: e.target.value })} disabled={!canConfigure} />
            </Field>
            <Field label="Address Label (Fictional)" className="sm:col-span-2">
              <Input value={profileForm.addressLabel} onChange={(e) => setProfileForm({ ...profileForm, addressLabel: e.target.value })} disabled={!canConfigure} />
            </Field>
            <Field label="Currency Symbol">
              <Select value={profileForm.currencySymbol} onChange={(e) => setProfileForm({ ...profileForm, currencySymbol: e.target.value })} disabled={!canConfigure}>
                <option value="₹">INR (₹)</option>
                <option value="$">USD ($)</option>
              </Select>
            </Field>
            <Field label="Default Tax Label (Demo)">
              <Input value={profileForm.defaultTaxLabel} onChange={(e) => setProfileForm({ ...profileForm, defaultTaxLabel: e.target.value })} disabled={!canConfigure} />
            </Field>
            <Field label="Default Tax Rate %">
              <Input type="number" min="0" max="40" value={profileForm.defaultTaxRatePercent} onChange={(e) => setProfileForm({ ...profileForm, defaultTaxRatePercent: Number(e.target.value) })} disabled={!canConfigure} />
            </Field>
            <Field label="Invoice Due Days">
              <Input type="number" min="1" max="90" value={profileForm.invoiceDueDays} onChange={(e) => setProfileForm({ ...profileForm, invoiceDueDays: Number(e.target.value) })} disabled={!canConfigure} />
            </Field>
            <Field label="Working Hours Label" className="sm:col-span-2">
              <Input value={profileForm.workingHoursLabel} onChange={(e) => setProfileForm({ ...profileForm, workingHoursLabel: e.target.value })} disabled={!canConfigure} />
            </Field>
            <Field label="Printable Footer Note" className="sm:col-span-2">
              <Textarea value={profileForm.printFooterNote} onChange={(e) => setProfileForm({ ...profileForm, printFooterNote: e.target.value })} disabled={!canConfigure} />
            </Field>
            {canConfigure && (
              <div className="sm:col-span-2 flex justify-end">
                <Button type="submit" size="sm"><Save className="h-3.5 w-3.5" /> Save Settings</Button>
              </div>
            )}
          </form>
        </Card>
      )}

      {tab === 'branches' && (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {branches.map((b) => (
            <Card key={b.id} className="p-4 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <Badge tone="teal">{b.code}</Badge>
                <Badge tone={b.active ? 'emerald' : 'slate'}>{b.active ? 'Active' : 'Inactive'}</Badge>
              </div>
              <div className="text-sm font-semibold text-[var(--text-primary)]">{b.name}</div>
              <div className="text-[var(--text-secondary)]">{b.regionLabel}</div>
              <div className="text-[var(--text-tertiary)]">Manager: {b.managerAlias}</div>
              <div className="text-[var(--text-tertiary)]">Hours: {b.workingHours}</div>
            </Card>
          ))}
        </div>
      )}

      {tab === 'roles' && (
        <Card className="p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
            <Shield className="h-4 w-4" />
            <span><strong>Demo roles — not secure authentication.</strong> Used strictly to preview role-gated workflows locally.</span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {ROLE_LIST.map((r) => (
              <div key={r.id} className="rounded-lg border border-[var(--border-color)] p-3 text-xs">
                <div className="font-semibold text-[var(--text-primary)]">{r.label}</div>
                <p className="mt-0.5 text-[var(--text-secondary)]">{r.description}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {Object.keys(r.permissions).map((mod) => (
                    <Badge key={mod} tone="slate">{mod}</Badge>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'rates' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-color)] bg-[var(--bg-subtle)]/60 text-[11px] font-semibold text-[var(--text-secondary)] uppercase">
                <tr>
                  <th className="px-3.5 py-2.5">Service Category</th>
                  <th className="px-3.5 py-2.5">Charge Basis</th>
                  <th className="px-3.5 py-2.5">Default Rate ({settings.currencySymbol})</th>
                  <th className="px-3.5 py-2.5">Default Tax %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {rateCards.map((rc) => (
                  <tr key={rc.id}>
                    <td className="px-3.5 py-2.5 font-medium text-[var(--text-primary)]">{rc.serviceCategory}</td>
                    <td className="px-3.5 py-2.5 text-[var(--text-secondary)]">{rc.chargeBasis}</td>
                    <td className="px-3.5 py-2.5">
                      <Input
                        type="number"
                        className="h-8 w-28"
                        disabled={!canConfigure}
                        value={rc.defaultRate}
                        onChange={(e) => upsertRateCard({ ...rc, defaultRate: Number(e.target.value) })}
                      />
                    </td>
                    <td className="px-3.5 py-2.5">
                      <Input
                        type="number"
                        className="h-8 w-20"
                        disabled={!canConfigure}
                        value={rc.defaultTaxRate}
                        onChange={(e) => upsertRateCard({ ...rc, defaultTaxRate: Number(e.target.value) })}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'data' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Database className="h-4 w-4 text-[var(--accent-text)]" />
              <span>JSON Backup, Restore &amp; Reset</span>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Local browser storage is NOT production-grade security. Backup files are validated for schema and relationship integrity before replacing current records.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={handleBackupDownload}>
                <Download className="h-3.5 w-3.5" /> Download JSON Backup
              </Button>
              <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={!canConfigure}>
                <Upload className="h-3.5 w-3.5" /> Restore JSON Backup
              </Button>
              <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={handleRestoreFile} />
              <Button size="sm" variant="danger" onClick={() => setResetConfirmOpen(true)} disabled={!canConfigure}>
                <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
              </Button>
            </div>
          </Card>

          <Card className="p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              CSV Import — Service Sites
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Expected columns: <code>Customer,Site Label,Contact Alias,Access Window</code>. Rows are validated before import; duplicates are skipped.
            </p>
            <Button size="sm" variant="outline" onClick={() => csvRef.current?.click()} disabled={!canConfigure}>
              <Upload className="h-3.5 w-3.5" /> Choose CSV File
            </Button>
            <input ref={csvRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleCsvFile} />
            {csvPreview.length > 0 && (
              <div className="space-y-2">
                <div className="max-h-40 overflow-y-auto rounded-lg border border-[var(--border-color)] text-[11px]">
                  {csvPreview.map((r, i) => (
                    <div key={i} className={`flex items-center justify-between px-2.5 py-1.5 border-b border-[var(--border-color)] last:border-b-0 ${r.valid ? '' : 'bg-rose-50 dark:bg-rose-950/40'}`}>
                      <span>{r.customerName} — {r.siteLabel}</span>
                      <Badge tone={r.valid ? 'emerald' : 'rose'}>{r.valid ? 'Valid' : r.reason}</Badge>
                    </div>
                  ))}
                </div>
                <Button size="sm" onClick={commitCsvImport}>
                  Import {csvPreview.filter((r) => r.valid).length} Valid Row(s)
                </Button>
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'audit' && (
        <Card className="overflow-hidden">
          <div className="divide-y divide-[var(--border-color)]">
            {auditLogs.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Badge tone="teal">{a.entityRef}</Badge>
                  <Badge tone="slate">{a.action}</Badge>
                  <span className="truncate text-[var(--text-primary)]">{a.summary}</span>
                </div>
                <span className="text-[11px] text-[var(--text-tertiary)] shrink-0">
                  {a.actorRole.replace(/_/g, ' ')} · {formatDateTime(a.timestamp)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Modal
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        title="Reset All Demo Data?"
        subtitle="This will clear your local browser edits and restore the initial fictional dataset."
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setResetConfirmOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                resetDemoData()
                setResetConfirmOpen(false)
              }}
            >
              Confirm Reset
            </Button>
          </>
        }
      >
        <p className="text-xs text-[var(--text-secondary)]">
          Consider downloading a JSON backup first if you want to keep your created records.
        </p>
      </Modal>
    </div>
  )
}
