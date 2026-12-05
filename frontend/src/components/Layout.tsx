import { BookOpen, CalendarCheck, ClipboardCheck, Compass, Inbox, MessagesSquare, BedDouble, ShieldCheck, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { cx } from '../lib/cx'
import { DESTINATIONS } from '../lib/destinations'
import { searchHref } from '../lib/filters'
import { SEARCH_PATH } from '../lib/routes'
import type { Role } from '../lib/types'
import { Button } from './ui'
import { DucProvider } from '../chat/DucContext'

const NAV: { to: string; label: string; icon: LucideIcon; roles: (Role | 'anon')[] }[] = [
  { to: SEARCH_PATH, label: 'Tìm phòng', icon: Compass, roles: ['anon', 'guest', 'host', 'admin'] },
  { to: '/bookings', label: 'Đơn của tôi', icon: CalendarCheck, roles: ['guest'] },
  { to: '/host/rooms', label: 'Phòng', icon: BedDouble, roles: ['host'] },
  { to: '/host/bookings', label: 'Đơn đặt', icon: Inbox, roles: ['host'] },
  { to: '/host/approvals', label: 'Yêu cầu duyệt', icon: ClipboardCheck, roles: ['host'] },
  { to: '/admin/approvals', label: 'Duyệt', icon: ShieldCheck, roles: ['admin'] },
  { to: '/admin/chat-logs', label: 'Log hội thoại', icon: MessagesSquare, roles: ['admin'] },
  { to: '/admin/knowledge', label: 'Tài liệu', icon: BookOpen, roles: ['admin'] },
]

const YEAR = new Date().getFullYear()

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className={cx('font-display text-xl font-bold tracking-tight', light ? 'text-white' : 'text-navy-900')}>
      Homestay <span className={light ? 'text-mist-300' : 'text-ocean-500'}>Việt</span>
    </span>
  )
}

/** Shell for every route; `chat` is the assistant (Đức), shown on all pages. */
export default function Layout({ chat }: { chat?: ReactNode }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const who = user?.role ?? 'anon'
  // The landing page is full-bleed and handles its own containers.
  const fullBleed = useLocation().pathname === '/'

  return (
    <DucProvider>
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
          <NavLink to="/" aria-label="Trang chủ Homestay Việt">
            <Logo />
          </NavLink>
          <nav className="flex flex-1 flex-wrap gap-1">
            {NAV.filter((n) => n.roles.includes(who)).map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  cx('inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm', isActive ? 'bg-mist-100 font-semibold text-navy-900' : 'text-muted hover:bg-mist-100 hover:text-navy-900')
                }
              >
                <n.icon aria-hidden className="size-4" strokeWidth={1.8} />
                {n.label}
              </NavLink>
            ))}
          </nav>
          {user ? (
            <div className="flex items-center gap-3 text-sm">
              <span className="flex items-center gap-2 text-ink" data-testid="current-user">
                <span aria-hidden className="flex size-8 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-white">
                  {user.name.trim().charAt(0).toUpperCase()}
                </span>
                {user.name}
              </span>
              <Button
                variant="secondary"
                onClick={() => {
                  logout()
                  navigate('/')
                }}
              >
                Đăng xuất
              </Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => navigate('/login')}>
                Đăng nhập
              </Button>
              <Button onClick={() => navigate('/register')}>Đăng ký</Button>
            </div>
          )}
        </div>
      </header>
      <main className={fullBleed ? 'flex-1' : 'mx-auto w-full max-w-6xl flex-1 px-4 py-6'}>
        <Outlet />
      </main>
      <footer className={cx('bg-navy-900 text-mist-300', !fullBleed && 'mt-12')}>
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 text-sm sm:grid-cols-3">
          <div className="space-y-2">
            <Logo light />
            <p>Homestay chọn lọc tại 8 điểm đến, cùng trợ lý Đức tìm và đặt phòng giúp bạn.</p>
          </div>
          <div>
            <p className="mb-2 font-semibold text-white">Điểm đến</p>
            <ul className="grid grid-cols-2 gap-1">
              {DESTINATIONS.map((d) => (
                <li key={d.province}>
                  <Link to={searchHref({ province: d.province })} className="hover:text-white">
                    {d.province}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <p className="self-end text-xs text-faint sm:text-right">Ảnh minh họa: Unsplash · © {YEAR} Homestay Việt</p>
        </div>
      </footer>
      {chat}
    </div>
    </DucProvider>
  )
}
