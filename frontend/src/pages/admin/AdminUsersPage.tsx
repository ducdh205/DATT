import { useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { AdminTable, Pager, RowAction } from '../../components/admin/shared'
import { useAdminAction, useAdminList } from '../../components/admin/useAdmin'
import { Badge, Input, PageAlert, PageTitle, Select } from '../../components/ui'
import { askRequiredReason } from '../../lib/ask'
import { formatDate } from '../../lib/format'
import type { AdminUser } from '../../lib/types'

const ROLES: Record<string, { label: string; tone: 'slate' | 'sky' | 'amber' }> = {
  guest: { label: 'Khách', tone: 'slate' },
  host: { label: 'Chủ nhà', tone: 'sky' },
  admin: { label: 'Admin', tone: 'amber' },
}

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

      <AdminTable list={list} empty="Không có người dùng nào phù hợp." headers={['Người dùng', 'SĐT', 'Vai trò', 'Trạng thái', 'Ngày tạo', '']}>
        {(users) =>
          users.map((u) => {
            const r = ROLES[u.role] ?? { label: u.role, tone: 'slate' as const }
            return (
              <tr key={u.id}>
                <td className="px-3 py-2.5">
                  <p className="whitespace-nowrap font-medium">{u.name}</p>
                  <p className="text-xs text-muted">{u.email}</p>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-muted">{u.phone ?? '—'}</td>
                <td className="whitespace-nowrap px-3 py-2.5">
                  <Badge tone={r.tone}>{r.label}</Badge>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5">
                  {u.status === 'locked' ? (
                    <span title={u.lockedReason ?? ''}>
                      <Badge tone="rose">Đã khóa</Badge>
                    </span>
                  ) : (
                    <Badge tone="emerald">Hoạt động</Badge>
                  )}
                  {u.status === 'locked' && u.lockedReason && <p className="mt-1 max-w-48 truncate text-xs text-muted">{u.lockedReason}</p>}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-muted">{formatDate(u.createdAt)}</td>
                <td className="px-3 py-2.5 text-right">
                  {u.status === 'locked' ? (
                    <RowAction disabled={action.pending} onClick={() => action.run(`/admin/users/${u.id}/unlock`)}>
                      Mở khóa
                    </RowAction>
                  ) : (
                    u.role !== 'admin' &&
                    u.id !== me?.id && (
                      <RowAction danger disabled={action.pending} onClick={() => lock(u)}>
                        Khóa
                      </RowAction>
                    )
                  )}
                </td>
              </tr>
            )
          })
        }
      </AdminTable>
      <Pager meta={list.data?.meta} page={page} onPage={setPage} />
    </div>
  )
}
