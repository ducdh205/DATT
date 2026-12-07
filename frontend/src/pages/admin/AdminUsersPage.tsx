import { useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { AdminTable, Pager } from '../../components/admin/shared'
import { useAdminAction, useAdminList } from '../../components/admin/useAdmin'
import { Badge, Button, Input, PageAlert, PageTitle, Select } from '../../components/ui'
import { askRequiredReason } from '../../lib/ask'
import { formatDate } from '../../lib/format'
import type { AdminUser } from '../../lib/types'

const ROLE_LABELS: Record<string, string> = { guest: 'Khách', host: 'Chủ nhà', admin: 'Admin' }

export default function AdminUsersPage() {
  const { user: me } = useAuth()
  const [q, setQ] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const { list, page, setPage, filter } = useAdminList<AdminUser>('users', { q: q.trim(), role, status })
  const action = useAdminAction()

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

      <AdminTable list={list} empty="Không có người dùng nào phù hợp." headers={['Tên', 'Email', 'SĐT', 'Vai trò', 'Trạng thái', 'Ngày tạo', '']}>
        {(users) =>
          users.map((u) => (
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
          ))
        }
      </AdminTable>
      <Pager meta={list.data?.meta} page={page} onPage={setPage} />
    </div>
  )
}
