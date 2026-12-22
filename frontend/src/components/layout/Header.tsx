import { useQuery } from '@tanstack/react-query'
import { BedDouble, CalendarCheck, ClipboardCheck, Compass, Inbox, LayoutDashboard, ShieldCheck, Star, Wallet, type LucideIcon } from 'lucide-react'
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
type NavItem = { to: string; label: string; icon: LucideIcon; roles: (Role | 'anon')[]; end?: boolean; wideOnly?: boolean }

const NAV: NavItem[] = [
  { to: SEARCH_PATH, label: 'Tìm phòng', icon: Compass, roles: ['anon', 'guest', 'host', 'admin'] },
  { to: '/bookings', label: 'Đơn của tôi', icon: CalendarCheck, roles: ['guest'] },
  { to: '/host', label: 'Tổng quan', icon: LayoutDashboard, roles: ['host'], end: true },
  { to: '/host/rooms', label: 'Phòng', icon: BedDouble, roles: ['host'] },
  { to: '/host/bookings', label: 'Đơn đặt', icon: Inbox, roles: ['host'] },
  { to: '/host/approvals', label: 'Yêu cầu', icon: ClipboardCheck, roles: ['host'] },
  { to: '/host/reviews', label: 'Đánh giá', icon: Star, roles: ['host'] },
  // Menu hẹp không đủ chỗ cho mục thứ bảy; trang Tổng quan luôn có nút dẫn tới đây.
  { to: '/host/revenue', label: 'Doanh thu', icon: Wallet, roles: ['host'], wideOnly: true },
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
 * Màn hình hẹp: chữ nằm dưới biểu tượng; chủ nhà có nhiều mục nên menu xuống một hàng riêng.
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
      <div className={cx('mx-auto flex items-center gap-x-2 px-4 py-1.5 lg:gap-x-4 lg:py-3', isHost && 'max-lg:flex-wrap', wide ? 'max-w-7xl' : 'max-w-6xl')}>
        <NavLink to="/" aria-label="Trang chủ HST" className="inline-flex min-h-11 items-center lg:min-h-0">
          <Logo light={overlay} />
        </NavLink>
        <nav className={cx('flex min-w-0 flex-1 gap-1', isHost && 'max-lg:order-last max-lg:basis-full')}>
          {NAV.filter((item) => item.roles.includes(role)).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cx(
                  'relative flex min-h-11 flex-col items-center justify-center gap-1 whitespace-nowrap rounded-xl px-1.5 text-[11px] leading-none',
                  'lg:min-h-0 lg:flex-row lg:gap-1.5 lg:px-3 lg:py-1.5 lg:text-sm lg:leading-normal',
                  isHost && 'max-lg:flex-1',
                  item.wideOnly && 'max-xl:hidden',
                  isHost && item.to === SEARCH_PATH && 'max-lg:hidden', // ít dùng khi quản lý nhà, nhường chỗ cho mục khác
                  linkColors(overlay, isActive),
                )
              }
            >
              <item.icon aria-hidden className="size-5 lg:size-4" strokeWidth={1.8} />
              {item.label}
              {!!waiting[item.to] && (
                <span className="rounded-full bg-rose-600 px-1.5 text-xs font-semibold leading-4 text-white max-lg:absolute max-lg:left-1/2 max-lg:top-0 max-lg:ml-1">{waiting[item.to]}</span>
              )}
            </NavLink>
          ))}
        </nav>
        <AccountArea overlay={overlay} />
      </div>
    </header>
  )
}
