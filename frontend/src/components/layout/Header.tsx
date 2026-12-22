import { useQuery } from '@tanstack/react-query'
import { BedDouble, CalendarCheck, ClipboardCheck, Compass, Inbox, LayoutDashboard, ShieldCheck, type LucideIcon } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { apiFetch } from '../../lib/api'
import { cx } from '../../lib/cx'
import { KEEP_FRESH } from '../../lib/keepFresh'
import { queryKeys } from '../../lib/queryKeys'
import { SEARCH_PATH } from '../../lib/routes'
import type { Role } from '../../lib/types'
import { usePendingCount } from '../host/usePendingCount'
import AccountArea from './AccountArea'
import Logo from './Logo'

/** Mục nào hiện cho vai trò nào. `anon` là khách chưa đăng nhập. */
const NAV: { to: string; label: string; icon: LucideIcon; roles: (Role | 'anon')[]; end?: boolean }[] = [
  { to: SEARCH_PATH, label: 'Tìm phòng', icon: Compass, roles: ['anon', 'guest', 'host', 'admin'] },
  { to: '/bookings', label: 'Đơn của tôi', icon: CalendarCheck, roles: ['guest'] },
  { to: '/host', label: 'Tổng quan', icon: LayoutDashboard, roles: ['host'], end: true },
  { to: '/host/rooms', label: 'Phòng', icon: BedDouble, roles: ['host'] },
  { to: '/host/bookings', label: 'Đơn đặt', icon: Inbox, roles: ['host'] },
  { to: '/host/approvals', label: 'Yêu cầu duyệt', icon: ClipboardCheck, roles: ['host'] },
  { to: '/admin', label: 'Quản trị', icon: ShieldCheck, roles: ['admin'] },
]

function linkColors(overlay: boolean, isActive: boolean): string {
  if (overlay) return 'text-white/90 hover:bg-white/10 hover:text-white'
  if (isActive) return 'bg-mist-100 font-semibold text-navy-900'
  return 'text-muted hover:bg-mist-100 hover:text-navy-900'
}

/**
 * Thanh đầu trang.
 * - overlay: đang nằm đè lên ảnh lớn của trang chủ (nền trong, chữ trắng)
 * - landing: trang chủ, thanh đứng yên phía trên nội dung
 * - wide: trang chủ nhà và quản trị, rộng hơn
 */
export default function Header({ overlay, landing, wide }: { overlay: boolean; landing: boolean; wide: boolean }) {
  const { user } = useAuth()
  const role = user?.role ?? 'anon'
  const isHost = role === 'host'
  const waitingRequests = useQuery({
    queryKey: queryKeys.approvalsWaiting,
    queryFn: () => apiFetch<unknown[]>('/approvals?status=pending&limit=1'),
    enabled: isHost,
    ...KEEP_FRESH,
  }).data?.meta?.total
  // Đơn mới và yêu cầu đang chờ chủ nhà trả lời: hiện ngay trên menu để không bị bỏ sót.
  const waiting: Record<string, number | undefined> = {
    '/host/bookings': usePendingCount(isHost),
    '/host/approvals': waitingRequests,
  }

  return (
    <header
      data-overlay={overlay ? 'true' : 'false'}
      className={cx(
        'top-0 z-30 border-b transition-colors duration-300',
        landing ? 'fixed inset-x-0' : 'sticky',
        overlay ? 'border-white/20 bg-transparent' : 'border-line bg-white/90 backdrop-blur',
      )}
    >
      <div className={cx('mx-auto flex items-center gap-2 px-4 py-3 md:gap-4', wide ? 'max-w-7xl' : 'max-w-6xl')}>
        <NavLink to="/" aria-label="Trang chủ HST">
          <Logo light={overlay} />
        </NavLink>
        <nav className="flex min-w-0 flex-1 gap-1">
          {NAV.filter((item) => item.roles.includes(role)).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={item.label}
              className={({ isActive }) => cx('inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm md:px-3', linkColors(overlay, isActive))}
            >
              <item.icon aria-hidden className="size-4" strokeWidth={1.8} />
              <span className="hidden md:inline">{item.label}</span>
              {!!waiting[item.to] && (
                <span className="rounded-full bg-rose-600 px-1.5 text-xs font-semibold text-white">{waiting[item.to]}</span>
              )}
            </NavLink>
          ))}
        </nav>
        <AccountArea overlay={overlay} />
      </div>
    </header>
  )
}
