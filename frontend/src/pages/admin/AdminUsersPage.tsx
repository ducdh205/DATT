import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { ADMIN_PAGE_SIZE, Pager, useAdminAction } from '../../components/admin/shared'
import { Badge, Button, Card, Input, PageAlert, PageTitle, QueryStatus, Select } from '../../components/ui'
import { apiFetch } from '../../lib/api'
import { askRequiredReason } from '../../lib/ask'
import { formatDate } from '../../lib/format'
import type { AdminUser } from '../../lib/types'

const ROLE_LABELS: Record<string, string> = { guest: 'Khách', host: 'Chủ nhà', admin: 'Admin' }

export default function AdminUsersPage() {
  const { user: me } = useAuth()
  const [q, setQ] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const action = useAdminAction()

  const params = new URLSearchParams({ page: String(page), limit: String(ADMIN_PAGE_SIZE) })
  if (q.trim()) params.set('q', q.trim())
  if (role) params.set('role', role)
  if (status) params.set('status', status)
  const users = useQuery({
    queryKey: ['admin', 'users', params.toString()],
    queryFn: () => apiFetch<AdminUser[]>(`/admin/users?${params}`),
    placeholderData: keepPreviousData,
  })
  const filter = (set: (v: string) => void) => (v: string) => {
    set(v)
    setPage(1)
  }

  const lock = (u: AdminUser) => {
    const reason = askRequiredReason(`Lý do khóa tài khoản ${u.email}`)
    if (reason) action.run(`/admin/users/${u.id}/lock`, { reason })
  }

  return (
    <div>
      <PageTitle>Người dùng</PageTitle>
      {action.error && <PageAlert>{action.error}</PageAlert>}
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Input type="search" aria-label="Tìm người dùng" placeholder="Tìm tên hoặc email" value={q} onChange={(e) => filter(setQ)(e.target.value)} />
        <Select aria-label="Vai trò" value={role} onChange={(e) => filter(setRole)(e.target.value)}>
          <option value="">Mọi vai trò</option>
          <option value="guest">Khách</option>
          <option value="host">Chủ nhà</option>
          <option value="admin">Admin</option>
        </Select>
        <Select aria-label="Trạng thái" value={status} onChange={(e) => filter(setStatus)(e.target.value)}>
          <option value="">Mọi trạng thái</option>
          <option value="active">Hoạt động</option>
          <option value="locked">Đã khóa</option>
        </Select>
      </div>

      <QueryStatus query={users} />
      {users.data && users.data.data.length === 0 && <p className="text-muted">Không có người dùng nào phù hợp.</p>}
      {users.data && users.data.data.length > 0 && (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="p-3 font-medium">Tên</th>
                <th className="p-3 font-medium">Email</th>
                <th className="p-3 font-medium">SĐT</th>
                <th className="p-3 font-medium">Vai trò</th>
                <th className="p-3 font-medium">Trạng thái</th>
                <th className="p-3 font-medium">Ngày tạo</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-mist-100">
              {users.data.data.map((u) => (
                <tr key={u.id}>
                  <td className="p-3 font-medium">{u.name}</td>
                  <td className="p-3 text-muted">{u.email}</td>
                  <td className="p-3 text-muted">{u.phone ?? '—'}</td>
                  <td className="p-3">{ROLE_LABELS[u.role] ?? u.role}</td>
                  <td className="p-3">
                    {u.status === 'locked' ? (
                      <span title={u.lockedReason ?? ''}>
                        <Badge tone="rose">Đã khóa</Badge>
                      </span>
                    ) : (
                      <Badge tone="emerald">Hoạt động</Badge>
                    )}
                  </td>
                  <td className="p-3 text-muted">{formatDate(u.createdAt)}</td>
                  <td className="p-3 text-right">
                    {u.status === 'locked' ? (
                      <Button variant="secondary" disabled={action.pending} onClick={() => action.run(`/admin/users/${u.id}/unlock`)}>
                        Mở khóa
                      </Button>
                    ) : (
                      u.role !== 'admin' &&
                      u.id !== me?.id && (
                        <Button variant="danger" disabled={action.pending} onClick={() => lock(u)}>
                          Khóa
                        </Button>
                      )
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <Pager meta={users.data?.meta} page={page} onPage={setPage} />
    </div>
  )
}
