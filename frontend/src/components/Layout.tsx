import type { ReactNode } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { cx } from '../lib/cx'
import type { Role } from '../lib/types'
import { Button } from './ui'

const NAV: { to: string; label: string; roles: (Role | 'anon')[] }[] = [
  { to: '/', label: 'Tìm phòng', roles: ['anon', 'guest', 'host', 'admin'] },
  { to: '/bookings', label: 'Đơn của tôi', roles: ['guest'] },
  { to: '/host/rooms', label: 'Phòng', roles: ['host'] },
  { to: '/host/bookings', label: 'Đơn đặt', roles: ['host'] },
  { to: '/host/approvals', label: 'Yêu cầu duyệt', roles: ['host'] },
  { to: '/admin/approvals', label: 'Duyệt', roles: ['admin'] },
  { to: '/admin/chat-logs', label: 'Log hội thoại', roles: ['admin'] },
  { to: '/admin/knowledge', label: 'Tài liệu', roles: ['admin'] },
]

/** Shell for every route; `chat` is the floating assistant widget, shown on all pages. */
export default function Layout({ chat }: { chat?: ReactNode }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const who = user?.role ?? 'anon'

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
          <NavLink to="/" className="text-lg font-bold text-teal-800">
            Homestay<span className="text-amber-600">Việt</span>
          </NavLink>
          <nav className="flex flex-1 flex-wrap gap-1">
            {NAV.filter((n) => n.roles.includes(who)).map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.to === '/'}
                className={({ isActive }) => cx('rounded-lg px-3 py-1.5 text-sm', isActive ? 'bg-teal-50 font-medium text-teal-800' : 'text-slate-600 hover:bg-slate-100')}
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          {user ? (
            <div className="flex items-center gap-3 text-sm">
              <span className="text-slate-700" data-testid="current-user">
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
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>
      {chat}
    </div>
  )
}
