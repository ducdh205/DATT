import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { homeFor } from '../lib/routes'
import type { Role } from '../lib/types'
import { useAuth } from './AuthContext'

export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user, ready } = useAuth()
  const location = useLocation()
  if (!ready) return <p className="p-8 text-center text-muted">Đang tải...</p>
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />
  if (!roles.includes(user.role)) {
    return (
      <div className="space-y-4 p-8 text-center">
        <p className="text-muted">Bạn không có quyền xem trang này.</p>
        <Link to={homeFor(user.role)} className="inline-block rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy-700">
          {user.role === 'guest' ? 'Về trang chủ' : 'Về trang quản lý'}
        </Link>
      </div>
    )
  }
  return <>{children}</>
}
