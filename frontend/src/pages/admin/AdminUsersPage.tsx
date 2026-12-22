import { CalendarCheck } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { ReasonDialog, type ReasonRequest } from '../../components/admin/Dialog'
import ResetPassword from '../../components/admin/ResetPassword'
import { AdminTable, NormalState, RowAction, SearchInput, Toast } from '../../components/admin/shared'
import UpcomingBookings from '../../components/admin/UpcomingBookings'
import { useAdminAction, useAdminList } from '../../components/admin/useAdmin'
import { Badge, PageTitle, Select } from '../../components/ui'
import { cx } from '../../lib/cx'
import { formatDate } from '../../lib/format'
import type { AdminUser } from '../../lib/types'

const ROLES: Record<string, { label: string; tone: 'slate' | 'sky' | 'amber' }> = {
  guest: { label: 'Khách', tone: 'slate' },
  host: { label: 'Chủ nhà', tone: 'sky' },
  admin: { label: 'Admin', tone: 'amber' },
}

const RESET_REQUESTED = 'reset'

export default function AdminUsersPage() {
  const { user: me } = useAuth()
  const list = useAdminList<AdminUser>('/admin/users', ['q', 'role', 'status', 'resetRequested'])
  const { filters, setFilters } = list
  const action = useAdminAction()
  const [ask, setAsk] = useState<ReasonRequest | null>(null)
  const [resetting, setResetting] = useState<AdminUser | null>(null)

  // "Quên mật khẩu" nằm chung ô chọn với trạng thái cho gọn, nhưng server lọc bằng tham số riêng.
  const statusChoice = filters.resetRequested ? RESET_REQUESTED : filters.status
  const chooseStatus = (choice: string) =>
    setFilters(choice === RESET_REQUESTED ? { status: '', resetRequested: 'true' } : { status: choice, resetRequested: '' })

  const lock = (u: AdminUser) =>
    setAsk({
      title: 'Khóa tài khoản',
      about: (
        <>
          <p className="font-semibold text-ink">{u.name}</p>
          <p>{u.email}</p>
          <p className="mt-1">{u.role === 'host' ? 'Không đăng nhập được, homestay của họ ngừng hiển thị.' : 'Không đăng nhập được cho đến khi mở khóa.'}</p>
          <UpcomingBookings
            filter={`q=${encodeURIComponent(u.email)}`}
            consequence={
              u.role === 'host'
                ? 'Các đơn này vẫn giữ nguyên; khách thấy báo ở “Đơn của tôi” và hủy được ngay.'
                : 'Các đơn này vẫn giữ phòng; muốn trả phòng cho chủ nhà thì hủy từng đơn.'
            }
          />
        </>
      ),
      confirm: 'Khóa tài khoản',
      reasons: ['Có dấu hiệu lừa đảo', 'Spam', 'Vi phạm chính sách'],
      onConfirm: (reason) => action.run(`/admin/users/${u.id}/lock`, `Đã khóa ${u.name}`, { reason }),
    })

  return (
    <div>
      <PageTitle>Người dùng</PageTitle>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-[1fr_11rem_11rem]">
        <SearchInput className="max-sm:col-span-2" label="Tìm người dùng" placeholder="Tên, email hoặc SĐT" value={filters.q} onSearch={(q) => setFilters({ q })} />
        <Select aria-label="Vai trò" value={filters.role} onChange={(e) => setFilters({ role: e.target.value })}>
          <option value="">Mọi vai trò</option>
          <option value="guest">Khách</option>
          <option value="host">Chủ nhà</option>
          <option value="admin">Admin</option>
        </Select>
        <Select aria-label="Trạng thái" value={statusChoice} onChange={(e) => chooseStatus(e.target.value)}>
          <option value="">Mọi trạng thái</option>
          <option value="active">Hoạt động</option>
          <option value="locked">Đã khóa</option>
          <option value={RESET_REQUESTED}>Quên mật khẩu</option>
        </Select>
      </div>

      <AdminTable list={list} unit="người dùng" empty="Không có người dùng nào phù hợp." headers={['Người dùng', 'SĐT', 'Vai trò', 'Trạng thái', 'Ngày tạo', '']}>
        {(users) =>
          users.map((u) => {
            const r = ROLES[u.role] ?? { label: u.role, tone: 'slate' as const }
            return (
              <tr key={u.id}>
                <td className="max-lg:basis-full">
                  <p className="font-medium">{u.name}</p>
                  <p className="break-all text-xs text-muted">{u.email}</p>
                </td>
                <td className={cx('whitespace-nowrap tabular-nums text-muted', !u.phone && 'max-lg:hidden')}>
                  {u.phone ? (
                    <a href={`tel:${u.phone}`} className="hover:text-navy-900 hover:underline">
                      {u.phone}
                    </a>
                  ) : (
                    '—'
                  )}
                </td>
                <td>
                  <Badge tone={r.tone}>{r.label}</Badge>
                </td>
                <td>
                  {u.status === 'locked' ? (
                    <>
                      <Badge tone="rose">Đã khóa</Badge>
                      {u.lockedReason && <p className="mt-1 max-w-56 text-xs text-muted">{u.lockedReason}</p>}
                    </>
                  ) : (
                    <NormalState>Hoạt động</NormalState>
                  )}
                  {u.resetRequestedAt && <Badge tone="amber" className="ml-1">Quên mật khẩu</Badge>}
                </td>
                <td className="whitespace-nowrap tabular-nums text-muted max-lg:hidden">{formatDate(u.createdAt)}</td>
                <td className="max-lg:ml-auto">
                  <div className="flex items-center justify-end gap-3">
                    {u.role !== 'admin' && (
                      <Link
                        to={`/admin/bookings?q=${encodeURIComponent(u.email)}`}
                        className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-navy-700 hover:underline"
                      >
                        <CalendarCheck aria-hidden className="size-3.5" /> Đơn
                      </Link>
                    )}
                    {u.resetRequestedAt && u.role !== 'admin' && <RowAction onClick={() => setResetting(u)}>Cấp mật khẩu</RowAction>}
                    {u.status === 'locked' ? (
                      <RowAction disabled={action.pending} onClick={() => action.run(`/admin/users/${u.id}/unlock`, `Đã mở khóa ${u.name}`)}>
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
                  </div>
                </td>
              </tr>
            )
          })
        }
      </AdminTable>
      {resetting && <ResetPassword user={resetting} onClose={() => setResetting(null)} />}
      {ask && <ReasonDialog request={ask} onClose={() => setAsk(null)} />}
      <Toast notice={action.notice} onClose={action.dismiss} />
    </div>
  )
}
