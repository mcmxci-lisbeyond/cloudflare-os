import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import {
  ArrowClockwise,
  Buildings,
  CalendarBlank,
  CaretRight,
  ChartLineUp,
  ChartPieSlice,
  ChatCircleDots,
  ClipboardText,
  Handshake,
  House,
  Key,
  Lightning,
  Pulse,
  Receipt,
  ShareNetwork,
  ShieldCheck,
  Star,
  TrendUp,
} from '@phosphor-icons/react'
import SidebarItem from './SidebarItem'
import { useRailSidebar } from './railSidebarContext'
import {
  GATEKEEPER_APP_ROUTES,
  GATEKEEPER_APP_SIDEBAR,
  type GatekeeperAppRoute,
  type GatekeeperAppSidebarItemId,
  type GatekeeperAppSidebar,
  type GatekeeperAppSidebarSectionId,
  type GatekeeperAppSidebarTopItem,
} from '../../gatekeeperAppNavigation'

const icon = (Icon: typeof House) => <Icon size={14} weight="regular" />

const TOP: Record<GatekeeperAppSidebarTopItem, { label: string; icon: ReactNode }> = {
  home: { label: 'Home', icon: icon(House) },
  'ask-bifana': { label: 'Ask Bifana', icon: icon(ChatCircleDots) },
  properties: { label: 'Properties', icon: icon(Buildings) },
  calendar: { label: 'Calendar', icon: icon(CalendarBlank) },
}

const ITEMS: Record<GatekeeperAppSidebarItemId, { label: string; icon: ReactNode }> = {
  'business-pulse': { label: 'Business Pulse', icon: icon(ChartPieSlice) },
  'finance-invoices': { label: 'Invoices', icon: icon(Receipt) },
  'finance-pnl': { label: 'P&L', icon: icon(ChartLineUp) },
  'renovations-invoice-review': { label: 'Invoice review', icon: icon(Receipt) },
  'new-leads': { label: 'New Leads', icon: icon(TrendUp) },
  'owner-success': { label: 'Owner & Property Success', icon: icon(Handshake) },
  'guest-inbox': { label: 'Guest Inbox', icon: icon(ChatCircleDots) },
  'guest-success': { label: 'Guest Success', icon: icon(Star) },
  'revenue-management': { label: 'Revenue Management', icon: icon(ChartLineUp) },
  'cleaning-calendar': { label: 'Cleaning calendar', icon: icon(CalendarBlank) },
  onboarding: { label: 'Onboarding & QA', icon: icon(ClipboardText) },
  'admin-workflows': { label: 'Workflows', icon: icon(Lightning) },
  'admin-automations': { label: 'Automations', icon: icon(Pulse) },
  'admin-access': { label: 'Access', icon: icon(Key) },
  'admin-connections': { label: 'Connections', icon: icon(ShareNetwork) },
}

const pathOf = (route: GatekeeperAppRoute) => GATEKEEPER_APP_ROUTES[route]
const itemRoute = (section: GatekeeperAppSidebarSectionId, item: GatekeeperAppSidebarItemId) =>
  (GATEKEEPER_APP_SIDEBAR.sections[section].items as Record<string, GatekeeperAppRoute>)[item]

// Both the rail and palette use the host's validated route table, including for old cached reports.
export function destinations(sidebar: GatekeeperAppSidebar | null, includeAdmin = false) {
  const top: GatekeeperAppSidebarTopItem[] = ['home', 'calendar', 'properties', 'ask-bifana']
  const rows: { label: string; icon: ReactNode; to: ReturnType<typeof pathOf> }[] = top
    .filter(id => sidebar?.access === 'active' ? sidebar.top.includes(id) : id === 'home')
    .map(id => ({ ...TOP[id], to: pathOf(id) }))
  if (!sidebar) return rows
  const allowed = new Set(sidebar.sections.flatMap(section => section.items))
  for (const section of sidebar.sections) {
    for (const id of section.items) {
      if (section.id === 'admin') {
        if (!includeAdmin) continue
      } else {
        if (sidebar.access !== 'active') continue
        if (id === 'renovations-invoice-review' && allowed.has('finance-invoices')) continue
        if (!['finance-invoices', 'renovations-invoice-review', 'guest-inbox', 'onboarding', 'revenue-management'].includes(id)) continue
      }
      rows.push({ ...ITEMS[id], to: pathOf(itemRoute(section.id, id)) })
    }
  }
  return rows
}

export function SidebarTeams({ collapsed }: { collapsed: boolean }) {
  const { sidebar } = useRailSidebar()
  return (
    <nav aria-label="Main" className={`flex flex-col gap-0.5 ${collapsed ? 'px-2' : 'px-3'}`}>
      {destinations(sidebar).map(({ label, to, icon }) => (
        <SidebarItem key={to} to={to} label={label} icon={icon} collapsed={collapsed} />
      ))}
      {sidebar?.access === 'pending' && !collapsed && (
        <p className="px-2.5 py-2 text-[12px] leading-4 text-lb-rail-muted">Your access is being set up.</p>
      )}
      {sidebar?.access === 'unavailable' && (
        <button
          type="button"
          onClick={() => window.location.reload()}
          aria-label="Sections didn't load. Retry"
          title={collapsed ? "Sections didn't load. Retry" : undefined}
          className="press flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-left text-[12.5px] text-lb-rail-muted transition-[background-color,color] hover:bg-lb-rail-active hover:text-lb-rail-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lb-rail-label max-md:h-11"
        >
          <ArrowClockwise size={14} aria-hidden="true" className="shrink-0" />
          {!collapsed && <span>Sections didn't load · Retry</span>}
        </button>
      )}
    </nav>
  )
}

/** Admin tools in a footer pop-out, for access administrators only (LIS-307). */
export function RailAdmin({ collapsed }: { collapsed: boolean }) {
  const { sidebar } = useRailSidebar()
  const admin = sidebar?.sections.find(section => section.id === 'admin')
  const [open, setOpen] = useState(false)
  const wrapper = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const pathname = useRouterState({ select: s => s.location.pathname })

  useEffect(() => { setOpen(false) }, [pathname])
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setOpen(false); trigger.current?.focus() }
    }
    const onPointer = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  if (!admin || admin.items.length === 0) return null
  return (
    <div ref={wrapper} className={`relative shrink-0 border-t border-lb-rail-line py-2 ${collapsed ? 'px-2' : 'px-3'}`}>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Admin"
        title={collapsed ? 'Admin' : undefined}
        onClick={() => setOpen(value => !value)}
        className={[
          'press flex h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-lb-rail-ink-2 transition-[background-color,color] hover:bg-lb-rail-active hover:text-lb-rail-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lb-rail-label max-md:h-11',
          collapsed ? 'w-10 justify-center px-0' : 'w-full',
        ].join(' ')}
      >
        <ShieldCheck size={14} aria-hidden="true" className="shrink-0" />
        {!collapsed && <span className="min-w-0 flex-1 text-left">Admin</span>}
        {!collapsed && <CaretRight size={12} aria-hidden="true" className="shrink-0 text-lb-rail-muted" />}
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Admin"
          className="absolute bottom-2 left-full z-50 ml-2 flex w-56 flex-col gap-0.5 rounded-xl border border-kumo-line bg-kumo-base p-1.5 text-kumo-default max-md:bottom-full max-md:left-3 max-md:mb-1 max-md:ml-0"
        >
          {admin.items.map(item => (
            <Link
              key={item}
              role="menuitem"
              to={pathOf(itemRoute('admin', item)) as never}
              className="flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors hover:bg-kumo-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lb-rail-label max-md:h-11"
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center">{ITEMS[item].icon}</span>
              {ITEMS[item].label}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
