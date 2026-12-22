import { useQuery } from '@tanstack/react-query'
import {
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  Home,
  LayoutDashboard,
  MessagesSquare,
  Star,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { apiFetch } from '../../lib/api'
import { cx } from '../../lib/cx'
import { queryKeys } from '../../lib/queryKeys'
import type { AdminStats } from '../../lib/types'

const SECTIONS: { to: string; label: string; icon: LucideIcon; end?: boolean; badge?: true }[] = [
  { to: '/admin', label: 'Tổng quan', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'Người dùng', icon: Users },
  { to: '/admin/homestays', label: 'Homestay', icon: Home },
  { to: '/admin/bookings', label: 'Đơn đặt', icon: CalendarCheck },
  { to: '/admin/reviews', label: 'Đánh giá', icon: Star },
  { to: '/admin/approvals', label: 'Duyệt', icon: ClipboardCheck, badge: true },
  { to: '/admin/chat-logs', label: 'Chat AI', icon: MessagesSquare },
  { to: '/admin/knowledge', label: 'Tài liệu AI', icon: BookOpen },
]

/** Shared by the sidebar badge and the overview page (same query key, one request). */
export const adminStatsQuery = {
  queryKey: queryKeys.adminStats,
  queryFn: () => apiFetch<AdminStats>('/admin/stats'),
}

/** Left sidebar for every /admin page; becomes a scrollable row on narrow screens. */
export default function AdminLayout() {
  const stats = useQuery(adminStatsQuery)
  const pending = stats.data?.data.pendingApprovals ?? 0

  // On a phone the sections are a scrolling row: bring the current one into view.
  const { pathname } = useLocation()
  const row = useRef<HTMLUListElement>(null)
  useEffect(() => {
    const link = row.current?.querySelector<HTMLElement>('[aria-current=page]')
    if (row.current && link) row.current.scrollLeft = link.offsetLeft - row.current.offsetLeft - 40
  }, [pathname])

  return (
    <div className="flex flex-col gap-6 md:flex-row">
      <nav aria-label="Quản trị" className="md:w-56 md:shrink-0">
        <ul ref={row} className="flex gap-1 overflow-x-auto md:sticky md:top-20 md:flex-col md:overflow-visible">
          {SECTIONS.map((s) => (
            <li key={s.to} className="shrink-0">
              <NavLink
                to={s.to}
                end={s.end}
                className={({ isActive }) =>
                  cx(
                    'flex items-center gap-2 rounded-xl px-3 py-2 text-sm',
                    isActive ? 'bg-mist-100 font-semibold text-navy-900' : 'text-muted hover:bg-mist-100 hover:text-navy-900',
                  )
                }
              >
                <s.icon aria-hidden className="size-4" strokeWidth={1.8} />
                {s.label}
                {s.badge && pending > 0 && (
                  <span className="ml-auto rounded-full bg-rose-600 px-2 text-xs font-semibold text-white">{pending}</span>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  )
}
