import { useQuery } from '@tanstack/react-query'
import { CalendarCheck, ClipboardCheck, Compass, Inbox, LayoutDashboard, BedDouble, LogOut, ShieldCheck, type LucideIcon } from 'lucide-react'
import { startTransition, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { apiFetch } from '../lib/api'
import { cx } from '../lib/cx'
import { DESTINATIONS } from '../lib/destinations'
import { searchHref } from '../lib/filters'
import { queryKeys } from '../lib/queryKeys'
import { SEARCH_PATH, isWorkArea } from '../lib/routes'
import type { Role } from '../lib/types'
import { useScrolledPast } from '../lib/useScrolledPast'
import { Button } from './ui'
import { DucProvider, useDuc } from '../chat/DucContext'

const NAV: { to: string; label: string; icon: LucideIcon; roles: (Role | 'anon')[]; end?: boolean }[] = [
  { to: SEARCH_PATH, label: 'Tìm phòng', icon: Compass, roles: ['anon', 'guest', 'host', 'admin'] },
  { to: '/bookings', label: 'Đơn của tôi', icon: CalendarCheck, roles: ['guest'] },
  { to: '/host', label: 'Tổng quan', icon: LayoutDashboard, roles: ['host'], end: true },
  { to: '/host/rooms', label: 'Phòng', icon: BedDouble, roles: ['host'] },
  { to: '/host/bookings', label: 'Đơn đặt', icon: Inbox, roles: ['host'] },
  { to: '/host/approvals', label: 'Yêu cầu duyệt', icon: ClipboardCheck, roles: ['host'] },
  { to: '/admin', label: 'Quản trị', icon: ShieldCheck, roles: ['admin'] },
]

const YEAR = new Date().getFullYear()

function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className={cx('font-display text-xl tracking-tight', light ? 'text-white' : 'text-navy-900')}>
      HS<span className={light ? 'text-mist-300' : 'text-ocean-500'}>T</span>
    </span>
  )
}

/** Over the landing hero: white outline / text buttons instead of the solid ones. */
const overlayBtn = 'inline-flex items-center justify-center rounded-full px-4 py-2 text-sm font-semibold text-white transition-colors'

function Header({ overlay, landing, wide }: { overlay: boolean; landing: boolean; wide: boolean }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const who = user?.role ?? 'anon'
  // Requests waiting for the host's answer, shown on the menu so they are not missed.
  const waiting = useQuery({
    queryKey: queryKeys.approvalsWaiting,
    queryFn: () => apiFetch<unknown[]>('/approvals?status=pending&limit=1'),
    enabled: who === 'host',
  }).data?.meta?.total
  const signOut = () => {
    navigate('/')
    // Same render as the navigation: otherwise a login-only page sees "no user" first and redirects to /login.
    startTransition(logout)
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
          {NAV.filter((n) => n.roles.includes(who)).map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              title={n.label}
              className={({ isActive }) =>
                cx(
                  'inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm md:px-3',
                  overlay
                    ? 'text-white/90 hover:bg-white/10 hover:text-white'
                    : isActive
                      ? 'bg-mist-100 font-semibold text-navy-900'
                      : 'text-muted hover:bg-mist-100 hover:text-navy-900',
                )
              }
            >
              <n.icon aria-hidden className="size-4" strokeWidth={1.8} />
              <span className="hidden md:inline">{n.label}</span>
              {n.to === '/host/approvals' && !!waiting && (
                <span className="rounded-full bg-rose-600 px-1.5 text-xs font-semibold text-white">{waiting}</span>
              )}
            </NavLink>
          ))}
        </nav>
        {user ? (
          <div className={cx('flex shrink-0 items-center gap-2 text-sm md:gap-3', overlay ? 'text-white' : 'text-ink')}>
            <span className="flex items-center gap-2" data-testid="current-user">
              <span aria-hidden className={cx('flex size-8 items-center justify-center rounded-full text-xs font-bold', overlay ? 'bg-white text-navy-900' : 'bg-navy-900 text-white')}>
                {user.name.trim().charAt(0).toUpperCase()}
              </span>
              <span className="hidden md:inline">{user.name}</span>
            </span>
            {overlay ? (
              <button type="button" aria-label="Đăng xuất" className={cx(overlayBtn, 'border border-white/60 hover:bg-white/10')} onClick={signOut}>
                <LogOut aria-hidden className="size-4 md:hidden" />
                <span className="hidden md:inline">Đăng xuất</span>
              </button>
            ) : (
              <Button variant="secondary" aria-label="Đăng xuất" onClick={signOut}>
                <LogOut aria-hidden className="size-4 md:hidden" />
                <span className="hidden md:inline">Đăng xuất</span>
              </Button>
            )}
          </div>
        ) : overlay ? (
          <div className="flex gap-2">
            <button type="button" className={cx(overlayBtn, 'hover:bg-white/10')} onClick={() => navigate('/login')}>
              Đăng nhập
            </button>
            <button type="button" className={cx(overlayBtn, 'border border-white/60 hover:bg-white hover:text-navy-900')} onClick={() => navigate('/register')}>
              Đăng ký
            </button>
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
  )
}

const footHead = 'mb-3.5 text-[11px] font-semibold uppercase tracking-[0.24em] text-white'

function Footer({ gap }: { gap: boolean }) {
  const { setOpen } = useDuc()
  // "Đơn của tôi" is the guest bookings page; anonymous visitors get sent to login, hosts and admins cannot open it.
  const { user } = useAuth()
  const showBookings = !user || user.role === 'guest'
  return (
    <footer className={cx('bg-navy-950 text-mist-300', gap && 'mt-12')}>
      <div className="mx-auto grid max-w-6xl gap-8 px-4 pt-14 text-sm sm:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-3">
          <Logo light />
          <p className="max-w-xs">Homestay chọn lọc tại 8 điểm đến, cùng trợ lý Đức tìm và đặt phòng giúp bạn.</p>
        </div>
        <div>
          <p className={footHead}>Điểm đến</p>
          <ul className="grid grid-cols-2 gap-1.5">
            {DESTINATIONS.map((d) => (
              <li key={d.province}>
                <Link to={searchHref({ province: d.province })} className="hover:text-white">
                  {d.province}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className={footHead}>Hỗ trợ</p>
          <ul className="space-y-1.5">
            <li>
              <Link to={SEARCH_PATH} className="hover:text-white">
                Tìm phòng
              </Link>
            </li>
            {showBookings && (
              <li>
                <Link to="/bookings" className="hover:text-white">
                  Đơn của tôi
                </Link>
              </li>
            )}
            <li>
              <button type="button" onClick={() => setOpen(true)} className="hover:text-white">
                Trò chuyện với Đức
              </button>
            </li>
          </ul>
        </div>
      </div>
      <p className="mx-auto mt-10 max-w-6xl border-t border-white/10 px-4 py-5 text-center text-xs text-faint">
        Ảnh minh họa: Unsplash · © {YEAR} HST
      </p>
    </footer>
  )
}

/** One line under the host and admin pages, where the marketing footer only gets in the way. */
function SlimFooter() {
  return <footer className="mt-8 border-t border-line py-4 text-center text-xs text-muted">© {YEAR} HST</footer>
}

/** Shell for every route; `chat` is the assistant (Đức), shown on all pages. */
export default function Layout({ chat }: { chat?: ReactNode }) {
  // The landing page is full-bleed, handles its own containers, and has the header over its hero.
  const { pathname } = useLocation()
  const landing = pathname === '/'
  const work = isWorkArea(pathname)
  const solid = useScrolledPast(typeof window === 'undefined' ? 0 : window.innerHeight * 0.6, landing)

  return (
    <DucProvider>
      <div className="flex min-h-screen flex-col bg-canvas text-ink">
        <Header overlay={!solid} landing={landing} wide={work} />
        <main className={landing ? 'flex-1' : cx('mx-auto w-full flex-1 px-4 py-6', work ? 'max-w-7xl' : 'max-w-6xl')}>
          <Outlet />
        </main>
        {work ? <SlimFooter /> : <Footer gap={!landing} />}
        {chat}
      </div>
    </DucProvider>
  )
}
