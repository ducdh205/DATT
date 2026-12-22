import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import type { Role } from '../lib/types'
import { useAuth } from './AuthContext'

export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user, ready } = useAuth()
  const location = useLocation()
  if (!ready) return <p className="p-8 text-center text-muted">Đang tải...</p>
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />
  if (!roles.includes(user.role)) {
    return <p className="p-8 text-center text-muted">Bạn không có quyền xem trang này.</p>
  }
  return <>{children}</>
}
