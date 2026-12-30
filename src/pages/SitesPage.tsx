import { useMemo, useState } from 'react'
import {
  Archive,
  Copy,
  Download,
  Edit3,
  Eye,
  LayoutGrid,
  List,
  MapPin,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import { hasPermission, SITE_REQUEST_TYPES } from '@/domain/constants'
import type { ServiceSite, SiteRequestType, SiteStatus } from '@/domain/types'
import { serviceSiteSchema } from '@/domain/validation'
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
import { Drawer, Modal } from '@/components/ui/overlays'
import { formatDate } from '@/utils/format'
import { exportToCSV } from '@/utils/exporters'

export function SitesPage() {
  const sites = useAppStore((s) => s.sites)
  const bookings = useAppStore((s) => s.bookings)
  const branches = useAppStore((s) => s.branches)
  const activeBranchId = useAppStore((s) => s.activeBranchId)
  const activeRole = useAppStore((s) => s.activeRole)
  const createSite = useAppStore((s) => s.createSite)
  const updateSite = useAppStore((s) => s.updateSite)
  const duplicateSite = useAppStore((s) => s.duplicateSite)
  const archiveSite = useAppStore((s) => s.archiveSite)
  const pushToast = useAppStore((s) => s.pushToast)

  const canCreate = hasPermission(activeRole, 'sites', 'create')
  const canEdit = hasPermission(activeRole, 'sites', 'edit')
  const canArchive = hasPermission(activeRole, 'sites', 'archive')
  const canExport = hasPermission(activeRole, 'sites', 'export')

  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all_active')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<ServiceSite | null>(null)
  const [selected, setSelected] = useState<ServiceSite | null>(null)
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})

  const [form, setForm] = useState({
    branchId: activeBranchId === 'all' ? branches[0]?.id ?? 'br-chn' : activeBranchId,
    customerName: '',
    siteLabel: '',
    requestType: 'Routine Cleaning' as SiteRequestType,
    contactAlias: '',
    accessWindow: '07:00–11:00 AM',
    capacityBand: '6,000 L (Label)',
    serviceNotes: '',
    status: 'active' as SiteStatus,
  })

  const filteredSites = useMemo(() => {
    const q = search.trim().toLowerCase()
    return sites.filter((s) => {
      if (activeBranchId !== 'all' && s.branchId !== activeBranchId) return false
      if (statusFilter === 'all_active' && s.status === 'archived') return false
      if (statusFilter !== 'all' && statusFilter !== 'all_active' && s.status !== statusFilter) return false
      if (typeFilter !== 'all' && s.requestType !== typeFilter) return false
      if (
        q &&
        !s.refCode.toLowerCase().includes(q) &&
        !s.customerName.toLowerCase().includes(q) &&
        !s.siteLabel.toLowerCase().includes(q) &&
        !s.contactAlias.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [sites, activeBranchId, statusFilter, typeFilter, search])

  const openCreate = () => {
    setEditing(null)
    setFormErrors({})
    setForm({
      branchId: activeBranchId === 'all' ? branches[0]?.id ?? 'br-chn' : activeBranchId,
      customerName: '',
      siteLabel: '',
      requestType: 'Routine Cleaning',
      contactAlias: '',
      accessWindow: '07:00–11:00 AM',
      capacityBand: '6,000 L (Label)',
      serviceNotes: '',
      status: 'active',
    })
    setModalOpen(true)
  }

  const openEdit = (site: ServiceSite) => {
    setEditing(site)
    setFormErrors({})
    setForm({
      branchId: site.branchId,
      customerName: site.customerName,
      siteLabel: site.siteLabel,
      requestType: site.requestType,
      contactAlias: site.contactAlias,
      accessWindow: site.accessWindow,
      capacityBand: site.capacityBand,
      serviceNotes: site.serviceNotes,
      status: site.status,
    })
    setModalOpen(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = serviceSiteSchema.safeParse(form)
    if (!parsed.success) {
      const errs: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        errs[String(issue.path[0])] = issue.message
      }
      setFormErrors(errs)
      return
    }
    const res = editing ? updateSite(editing.id, parsed.data) : createSite(parsed.data)
    if (!res.ok) {
      pushToast({ title: 'Could not save site', description: res.error, type: 'error' })
      return
    }
    setModalOpen(false)
  }

  const handleExport = () => {
    exportToCSV(
      'leo-septicflow-sites.csv',
      ['Ref', 'Branch', 'Customer', 'Site Label', 'Request Type', 'Contact Alias', 'Access Window', 'Capacity Band', 'Status', 'Last Service'],
      filteredSites.map((s) => [
        s.refCode,
        branches.find((b) => b.id === s.branchId)?.code ?? s.branchId,
        s.customerName,
        s.siteLabel,
        s.requestType,
        s.contactAlias,
        s.accessWindow,
        s.capacityBand,
        s.status,
        s.lastServiceDate ?? '',
      ])
    )
    pushToast({ title: 'Sites exported to CSV', type: 'success' })
  }

  const selectedBookings = selected
    ? bookings.filter((b) => b.siteId === selected.id)
    : []

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <Card className="p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-[var(--text-tertiary)]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer, ref or site label…"
                className="pl-8"
              />
            </div>
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-auto min-w-[140px]"
              aria-label="Filter by status"
            >
              <option value="all_active">Active &amp; Pending</option>
              <option value="all">All (incl. Archived)</option>
              <option value="active">Active</option>
              <option value="pending_review">Pending Review</option>
              <option value="on_hold">On Hold</option>
              <option value="archived">Archived</option>
            </Select>
            <Select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-auto min-w-[160px]"
              aria-label="Filter by request type"
            >
              <option value="all">All Request Types</option>
              {SITE_REQUEST_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-[var(--border-color)] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`rounded-md p-1.5 cursor-pointer ${viewMode === 'table' ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]' : 'text-[var(--text-tertiary)]'}`}
                aria-label="Table view"
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`rounded-md p-1.5 cursor-pointer ${viewMode === 'cards' ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]' : 'text-[var(--text-tertiary)]'}`}
                aria-label="Card grid view"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
            </div>
            {canExport && (
              <Button variant="outline" size="sm" onClick={handleExport}>
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
            )}
            {canCreate && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" /> Add Site
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Content */}
      {filteredSites.length === 0 ? (
        <EmptyState
          icon={<MapPin className="h-5 w-5" />}
          title="No service sites match your filters"
          description="Try clearing your search or status filter, or create a new fictional service site record."
          action={canCreate ? <Button size="sm" onClick={openCreate}>Add Service Site</Button> : undefined}
        />
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {filteredSites.map((s) => (
            <Card key={s.id} className="flex flex-col justify-between p-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold text-[var(--accent-text)]">{s.refCode}</span>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">{s.customerName}</h3>
                    <p className="text-xs text-[var(--text-secondary)]">{s.siteLabel}</p>
                  </div>
                  <StatusBadge status={s.status} />
                </div>
                <dl className="mt-3 space-y-1 text-xs text-[var(--text-secondary)]">
                  <div className="flex justify-between"><dt className="text-[var(--text-tertiary)]">Request:</dt><dd>{s.requestType}</dd></div>
                  <div className="flex justify-between"><dt className="text-[var(--text-tertiary)]">Access:</dt><dd>{s.accessWindow}</dd></div>
                  <div className="flex justify-between"><dt className="text-[var(--text-tertiary)]">Contact:</dt><dd className="truncate max-w-[180px]">{s.contactAlias}</dd></div>
                </dl>
              </div>
              <div className="mt-3 flex items-center justify-end gap-1.5 border-t border-[var(--border-color)] pt-2.5">
                <Button variant="ghost" size="sm" onClick={() => setSelected(s)}>
                  <Eye className="h-3.5 w-3.5" /> View
                </Button>
                {canEdit && (
                  <Button variant="ghost" size="sm" onClick={() => openEdit(s)}>
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-color)] bg-[var(--bg-subtle)]/60 text-[11px] font-semibold text-[var(--text-secondary)] uppercase">
                <tr>
                  <th className="px-3.5 py-2.5">Ref</th>
                  <th className="px-3.5 py-2.5">Customer &amp; Site Label</th>
                  <th className="px-3.5 py-2.5">Request Type</th>
                  <th className="px-3.5 py-2.5">Contact Alias</th>
                  <th className="px-3.5 py-2.5">Access Window</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5">Last Visit</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {filteredSites.map((s) => (
                  <tr key={s.id} className="hover:bg-[var(--bg-subtle)]/40">
                    <td className="px-3.5 py-2.5 font-semibold text-[var(--accent-text)] whitespace-nowrap">{s.refCode}</td>
                    <td className="px-3.5 py-2.5">
                      <div className="font-medium text-[var(--text-primary)]">{s.customerName}</div>
                      <div className="text-[11px] text-[var(--text-tertiary)]">{s.siteLabel}</div>
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap text-[var(--text-secondary)]">{s.requestType}</td>
                    <td className="px-3.5 py-2.5 text-[var(--text-secondary)]">{s.contactAlias}</td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap text-[var(--text-secondary)]">{s.accessWindow}</td>
                    <td className="px-3.5 py-2.5"><StatusBadge status={s.status} /></td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap text-[var(--text-tertiary)]">{formatDate(s.lastServiceDate)}</td>
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => setSelected(s)} title="View details" className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"><Eye className="h-3.5 w-3.5" /></button>
                        {canEdit && (
                          <button type="button" onClick={() => openEdit(s)} title="Edit site" className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"><Edit3 className="h-3.5 w-3.5" /></button>
                        )}
                        {canCreate && (
                          <button type="button" onClick={() => duplicateSite(s.id)} title="Duplicate site" className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"><Copy className="h-3.5 w-3.5" /></button>
                        )}
                        {canArchive && (
                          <button
                            type="button"
                            onClick={() => {
                              const res = archiveSite(s.id, s.status === 'archived')
                              if (!res.ok) pushToast({ title: 'Blocked', description: res.error, type: 'error' })
                            }}
                            title={s.status === 'archived' ? 'Restore site' : 'Archive site'}
                            className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                          >
                            {s.status === 'archived' ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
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

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Service Site (${editing.refCode})` : 'New Service Site'}
        subtitle="Use fictional site labels and contact aliases only — no real personal addresses."
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handleSubmit}>{editing ? 'Save Changes' : 'Create Site'}</Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Field label="Branch / Hub" required error={formErrors.branchId}>
            <Select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
            </Select>
          </Field>
          <Field label="Request Type" required error={formErrors.requestType}>
            <Select value={form.requestType} onChange={(e) => setForm({ ...form, requestType: e.target.value as SiteRequestType })}>
              {SITE_REQUEST_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
          </Field>
          <Field label="Customer Name" required error={formErrors.customerName}>
            <Input value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} placeholder="e.g., Kaveri Residency Association" />
          </Field>
          <Field label="Site Label (No real address)" required error={formErrors.siteLabel}>
            <Input value={form.siteLabel} onChange={(e) => setForm({ ...form, siteLabel: e.target.value })} placeholder="e.g., North Block Utility Point (Label)" />
          </Field>
          <Field label="Contact Alias" required error={formErrors.contactAlias}>
            <Input value={form.contactAlias} onChange={(e) => setForm({ ...form, contactAlias: e.target.value })} placeholder="e.g., Facility Desk — +91-90000-00001" />
          </Field>
          <Field label="Access Window" required error={formErrors.accessWindow}>
            <Input value={form.accessWindow} onChange={(e) => setForm({ ...form, accessWindow: e.target.value })} placeholder="e.g., 07:00–11:00 AM" />
          </Field>
          <Field label="Capacity Band (Label)" required error={formErrors.capacityBand}>
            <Input value={form.capacityBand} onChange={(e) => setForm({ ...form, capacityBand: e.target.value })} placeholder="e.g., 6,000 L (Label)" />
          </Field>
          <Field label="Status" required error={formErrors.status}>
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as SiteStatus })}>
              <option value="active">Active</option>
              <option value="pending_review">Pending Review</option>
              <option value="on_hold">On Hold</option>
              <option value="archived">Archived</option>
            </Select>
          </Field>
          <Field label="Service Notes (Administrative only)" className="sm:col-span-2" error={formErrors.serviceNotes}>
            <Textarea value={form.serviceNotes} onChange={(e) => setForm({ ...form, serviceNotes: e.target.value })} placeholder="Optional gate note or scheduling preference…" />
          </Field>
        </form>
      </Modal>

      {/* Detail Slide-over Drawer */}
      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.refCode} · ${selected.customerName}` : ''}
        subtitle={selected?.siteLabel}
      >
        {selected && (
          <div className="space-y-5 text-xs">
            <div className="flex items-center gap-2">
              <StatusBadge status={selected.status} />
              <span className="text-[var(--text-tertiary)]">
                Hub: {branches.find((b) => b.id === selected.branchId)?.name ?? selected.branchId}
              </span>
            </div>
            <dl className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)]/40 p-3.5">
              <div><dt className="text-[var(--text-tertiary)]">Request Type</dt><dd className="font-medium text-[var(--text-primary)]">{selected.requestType}</dd></div>
              <div><dt className="text-[var(--text-tertiary)]">Contact Alias</dt><dd className="font-medium text-[var(--text-primary)]">{selected.contactAlias}</dd></div>
              <div><dt className="text-[var(--text-tertiary)]">Access Window</dt><dd className="font-medium text-[var(--text-primary)]">{selected.accessWindow}</dd></div>
              <div><dt className="text-[var(--text-tertiary)]">Capacity Band</dt><dd className="font-medium text-[var(--text-primary)]">{selected.capacityBand}</dd></div>
              <div className="col-span-2"><dt className="text-[var(--text-tertiary)]">Notes</dt><dd className="mt-0.5 text-[var(--text-secondary)]">{selected.serviceNotes || 'No notes recorded.'}</dd></div>
            </dl>
            <div>
              <h3 className="mb-2 font-semibold text-[var(--text-primary)]">
                Linked Bookings History ({selectedBookings.length})
              </h3>
              {selectedBookings.length === 0 ? (
                <p className="text-[var(--text-tertiary)]">No bookings linked to this service site yet.</p>
              ) : (
                <div className="space-y-2">
                  {selectedBookings.map((b) => (
                    <div key={b.id} className="flex items-center justify-between rounded-lg border border-[var(--border-color)] px-3 py-2">
                      <div>
                        <div className="font-semibold text-[var(--text-primary)]">{b.refCode} · {b.serviceCategory}</div>
                        <div className="text-[11px] text-[var(--text-tertiary)]">{formatDate(b.plannedStart)}</div>
                      </div>
                      <StatusBadge status={b.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  )
}
