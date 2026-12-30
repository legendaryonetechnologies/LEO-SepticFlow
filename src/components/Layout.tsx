import React, { useEffect, useMemo, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  Bot,
  Building2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileCheck2,
  FileSpreadsheet,
  LayoutDashboard,
  MapPin,
  Menu,
  MessageSquare,
  Moon,
  Receipt,
  Search,
  Settings,
  Sun,
  UserCog,
  X,
} from 'lucide-react'
import { BrandLogo } from '@/components/BrandLogo'
import { useAppStore } from '@/store/useAppStore'
import { hasPermission, ROLE_DEFINITIONS, ROLE_LIST } from '@/domain/constants'
import type { DemoRoleId, ModuleKey } from '@/domain/types'
import { cn } from '@/utils/cn'
import { Modal } from '@/components/ui/overlays'
import { ToastViewport } from '@/components/ui/ToastViewport'
import { Badge } from '@/components/ui/primitives'

interface NavItem {
  to: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  moduleKey: ModuleKey
}

interface NavGroup {
  label: string
  items: NavItem[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, moduleKey: 'dashboard' },
    ],
  },
  {
    label: 'Operations',
    items: [
      { to: '/sites', label: 'Clients & Sites', icon: MapPin, moduleKey: 'sites' },
      { to: '/bookings', label: 'Booking & Estimates', icon: CalendarClock, moduleKey: 'bookings' },
      { to: '/roster', label: 'Vehicle & Crew Roster', icon: Building2, moduleKey: 'roster' },
      { to: '/work-records', label: 'Service Work Records', icon: ClipboardCheck, moduleKey: 'workRecords' },
    ],
  },
  {
    label: 'Records & Billing',
    items: [
      { to: '/disposal', label: 'Disposal Docs', icon: FileCheck2, moduleKey: 'disposal' },
      { to: '/invoices', label: 'Invoices & Billing', icon: Receipt, moduleKey: 'invoices' },
      { to: '/reports', label: 'Report Centre', icon: FileSpreadsheet, moduleKey: 'reports' },
    ],
  },
  {
    label: 'Workspace',
    items: [
      { to: '/assistant', label: 'Local Assistant', icon: Bot, moduleKey: 'assistant' },
      { to: '/communications', label: 'Communications Demo', icon: MessageSquare, moduleKey: 'communications' },
      { to: '/settings', label: 'Settings & Data', icon: Settings, moduleKey: 'settings' },
    ],
  },
]

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Operations Dashboard',
  '/sites': 'Clients & Service Sites',
  '/bookings': 'Booking & Estimate Desk',
  '/roster': 'Vehicle & Crew Roster',
  '/work-records': 'Service Work Records',
  '/disposal': 'Disposal Documentation',
  '/invoices': 'Invoices & Billing',
  '/reports': 'Report Centre',
  '/assistant': 'Simulated Local Assistant',
  '/communications': 'Communications Demo',
  '/settings': 'Settings & Data Management',
}

export function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [notifOpen, setNotifOpen] = useState(false)

  const activeRole = useAppStore((s) => s.activeRole)
  const setActiveRole = useAppStore((s) => s.setActiveRole)
  const activeBranchId = useAppStore((s) => s.activeBranchId)
  const setActiveBranchId = useAppStore((s) => s.setActiveBranchId)
  const branches = useAppStore((s) => s.branches)
  const settings = useAppStore((s) => s.settings)
  const toggleTheme = useAppStore((s) => s.toggleTheme)
  const notifications = useAppStore((s) => s.notifications)
  const markNotificationRead = useAppStore((s) => s.markNotificationRead)
  const markAllNotificationsRead = useAppStore((s) => s.markAllNotificationsRead)

  const sites = useAppStore((s) => s.sites)
  const bookings = useAppStore((s) => s.bookings)
  const workRecords = useAppStore((s) => s.workRecords)
  const disposals = useAppStore((s) => s.disposals)
  const invoices = useAppStore((s) => s.invoices)

  useEffect(() => {
    const root = document.documentElement
    if (settings.theme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
  }, [settings.theme])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  const filteredNotifs = useMemo(
    () =>
      activeBranchId === 'all'
        ? notifications
        : notifications.filter((n) => n.branchId === activeBranchId),
    [notifications, activeBranchId]
  )
  const unreadCount = filteredNotifs.filter((n) => !n.read).length

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []
    const items: { id: string; group: string; label: string; sub: string; to: string }[] = []
    for (const s of sites) {
      if (
        s.refCode.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.siteLabel.toLowerCase().includes(q)
      ) {
        items.push({ id: s.id, group: 'Sites', label: `${s.refCode} · ${s.customerName}`, sub: s.siteLabel, to: '/sites' })
      }
    }
    for (const b of bookings) {
      if (b.refCode.toLowerCase().includes(q) || b.serviceCategory.toLowerCase().includes(q)) {
        items.push({ id: b.id, group: 'Bookings', label: `${b.refCode} · ${b.serviceCategory}`, sub: `Status: ${b.status}`, to: '/bookings' })
      }
    }
    for (const w of workRecords) {
      if (w.refCode.toLowerCase().includes(q) || w.completionNote.toLowerCase().includes(q)) {
        items.push({ id: w.id, group: 'Work Records', label: `${w.refCode}`, sub: w.completionNote, to: '/work-records' })
      }
    }
    for (const d of disposals) {
      if (
        d.refCode.toLowerCase().includes(q) ||
        d.receiptReference.toLowerCase().includes(q) ||
        d.disposalLocationLabel.toLowerCase().includes(q)
      ) {
        items.push({ id: d.id, group: 'Disposal Docs', label: `${d.refCode} · ${d.receiptReference || 'MISSING'}`, sub: d.disposalLocationLabel, to: '/disposal' })
      }
    }
    for (const i of invoices) {
      if (i.refCode.toLowerCase().includes(q) || i.customerName.toLowerCase().includes(q)) {
        items.push({ id: i.id, group: 'Invoices', label: `${i.refCode} · ${i.customerName}`, sub: `Balance: ₹${i.balanceAmount.toLocaleString('en-IN')}`, to: '/invoices' })
      }
    }
    return items.slice(0, 14)
  }, [searchQuery, sites, bookings, workRecords, disposals, invoices])

  const pageTitle = ROUTE_TITLES[location.pathname] ?? 'LEO SepticFlow'

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[var(--bg-sidebar)] text-[#E6E2D8]">
      <div className="flex h-15 items-center justify-between border-b border-white/10 px-3.5">
        <BrandLogo compact={!isMobile && collapsed} darkSurface />
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
            className="rounded-md p-1.5 text-[#9BB0B4] hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden rounded-md p-1 text-[#9BB0B4] hover:bg-white/10 hover:text-white lg:inline-flex cursor-pointer"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4" aria-label="Primary navigation">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) =>
            hasPermission(activeRole, item.moduleKey, 'view')
          )
          if (visibleItems.length === 0) return null
          return (
            <div key={group.label}>
              {(!collapsed || isMobile) && (
                <div className="mb-1.5 px-2.5 text-[10px] font-semibold tracking-wider text-[#7C9398] uppercase">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      title={collapsed && !isMobile ? item.label : undefined}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
                          isActive
                            ? 'bg-[var(--bg-sidebar-active)] text-white shadow-xs'
                            : 'text-[#C6D1D3] hover:bg-[var(--bg-sidebar-hover)] hover:text-white'
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  )
                })}
              </div>
            </div>
          )
        })}
      </nav>

      <div className="border-t border-white/10 p-3">
        {(!collapsed || isMobile) ? (
          <div className="rounded-lg bg-white/5 px-2.5 py-2 text-[11px]">
            <div className="font-medium text-[#D8E2E4]">Frontend-Only Demo</div>
            <div className="mt-0.5 text-[10px] text-[#8DA3A8]">
              Local browser storage · No live backend
            </div>
            <div className="mt-1.5 border-t border-white/10 pt-1.5 text-[10px] text-[#9BB0B4]">
              Powered by{' '}
              <a
                href="https://www.legendaryone.in"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-[#66CEC8] hover:underline"
              >
                Legendary One
              </a>
            </div>
          </div>
        ) : (
          <div className="flex justify-center text-[10px] font-bold text-[#66CEC8]" title="Powered by Legendary One">
            LO
          </div>
        )}
      </div>
    </div>
  )

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--bg-app)]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'no-print hidden shrink-0 transition-[width] duration-200 lg:block',
          collapsed ? 'w-[68px]' : 'w-[248px]'
        )}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-[264px] max-w-[85vw]">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Header */}
        <header className="no-print flex h-15 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-color)] bg-[var(--bg-surface)] px-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] text-[var(--text-tertiary)]">
                <span className="hidden sm:inline">LEO SepticFlow</span>
                <span className="hidden sm:inline">/</span>
                <span className="truncate font-medium text-[var(--text-secondary)]">{pageTitle}</span>
              </div>
              <h1 className="truncate text-sm font-semibold text-[var(--text-primary)] sm:text-[15px]">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Search trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-8 items-center gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)]/60 px-2.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              aria-label="Search records"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Search records…</span>
              <kbd className="hidden rounded border border-[var(--border-color)] bg-[var(--bg-surface)] px-1 text-[10px] text-[var(--text-tertiary)] md:inline">
                ⌘K
              </kbd>
            </button>

            {/* Branch Selector */}
            <select
              value={activeBranchId}
              onChange={(e) => setActiveBranchId(e.target.value)}
              aria-label="Select branch"
              className="hidden h-8 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--text-primary)] md:block cursor-pointer"
            >
              <option value="all">All Hubs (Combined)</option>
              {branches.filter((b) => b.active).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>

            {/* Demo Role Switcher */}
            <div className="hidden items-center gap-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)]/50 px-2 py-1 sm:flex">
              <UserCog className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <select
                value={activeRole}
                onChange={(e) => setActiveRole(e.target.value as DemoRoleId)}
                aria-label="Switch demo role"
                title="Demo roles — not secure authentication"
                className="bg-transparent text-xs font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer"
              >
                {ROLE_LIST.map((r) => (
                  <option key={r.id} value={r.id} className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                    {r.shortLabel}
                  </option>
                ))}
              </select>
            </div>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${settings.theme === 'dark' ? 'light' : 'dark'} mode`}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)]">
                    <div className="flex items-center justify-between border-b border-[var(--border-color)] px-3.5 py-2.5">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        Local Alerts ({unreadCount} unread)
                      </span>
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-[11px] font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    </div>
                    <div className="max-h-72 divide-y divide-[var(--border-color)] overflow-y-auto">
                      {filteredNotifs.length === 0 ? (
                        <div className="p-4 text-center text-xs text-[var(--text-tertiary)]">
                          No local alerts for this hub.
                        </div>
                      ) : (
                        filteredNotifs.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              markNotificationRead(n.id)
                              setNotifOpen(false)
                              navigate(n.linkTo)
                            }}
                            className={cn(
                              'w-full px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer',
                              !n.read && 'bg-[var(--accent-soft)]/50'
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[var(--text-primary)]">
                                {n.title}
                              </span>
                              <Badge
                                tone={
                                  n.severity === 'error'
                                    ? 'rose'
                                    : n.severity === 'warning'
                                    ? 'amber'
                                    : 'teal'
                                }
                              >
                                {n.severity}
                              </Badge>
                            </div>
                            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                              {n.detail}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 overflow-y-auto px-4 py-5 lg:px-6">
          <div className="mx-auto max-w-[1440px]">{children}</div>
          <footer className="no-print mx-auto mt-8 max-w-[1440px] border-t border-[var(--border-color)] pt-3 pb-4 text-[11px] text-[var(--text-tertiary)] flex flex-wrap items-center justify-between gap-2">
            <span>
              LEO SepticFlow · Active role: <strong>{ROLE_DEFINITIONS[activeRole].label}</strong> (demo only — not secure auth)
            </span>
            <span>
              Powered by Legendary One · Synthetic administrative demo data only
            </span>
          </footer>
        </main>
      </div>

      {/* Global Search Modal */}
      <Modal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Search Local Records"
        subtitle="Jump to service sites, bookings, work records, disposal receipts or invoices."
        size="md"
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[var(--text-tertiary)]" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Type a reference (e.g. BKG-2404, RCP-DEMO, INV-9004) or customer..."
              className="h-10 w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)]/50 pr-3 pl-9 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          {searchQuery.trim() === '' ? (
            <p className="py-4 text-center text-xs text-[var(--text-tertiary)]">
              Start typing to search across all stored demo modules.
            </p>
          ) : searchResults.length === 0 ? (
            <p className="py-4 text-center text-xs text-[var(--text-tertiary)]">
              No matching records found for “{searchQuery}”.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-color)] rounded-lg border border-[var(--border-color)]">
              {searchResults.map((item) => (
                <button
                  key={`${item.group}-${item.id}`}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false)
                    setSearchQuery('')
                    navigate(item.to)
                  }}
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {item.label}
                    </div>
                    <div className="truncate text-[11px] text-[var(--text-secondary)]">
                      {item.sub}
                    </div>
                  </div>
                  <Badge tone="teal">{item.group}</Badge>
                </button>
              ))}
            </div>
          )}
        </div>
      </Modal>

      <ToastViewport />
    </div>
  )
}
