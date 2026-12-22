import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ReasonDialog, type ReasonRequest } from '../../components/admin/Dialog'
import { AdminTable, NormalState, RowAction, SearchInput, Toast } from '../../components/admin/shared'
import UpcomingBookings from '../../components/admin/UpcomingBookings'
import { useAdminAction, useAdminList } from '../../components/admin/useAdmin'
import { Badge, PageTitle, Select } from '../../components/ui'
import { PROVINCES, formatDate, formatRating } from '../../lib/format'
import type { AdminHomestay, AdminHomestayState } from '../../lib/types'

const STATES: Record<AdminHomestayState, { label: string; tone: 'emerald' | 'amber' | 'rose' | 'slate' }> = {
  published: { label: 'Đang đăng', tone: 'emerald' },
  pending_review: { label: 'Chờ duyệt', tone: 'amber' },
  rejected: { label: 'Đã từ chối', tone: 'rose' },
  admin_hidden: { label: 'Admin đã ẩn', tone: 'rose' },
  host_locked: { label: 'Chủ nhà bị khóa', tone: 'rose' },
  deleted: { label: 'Chủ nhà đã xóa', tone: 'slate' },
}

export default function AdminHomestaysPage() {
  const list = useAdminList<AdminHomestay>('/admin/homestays', ['q', 'state', 'province'])
  const { filters, setFilters } = list
  const action = useAdminAction()
  const [ask, setAsk] = useState<ReasonRequest | null>(null)

  const hide = (h: AdminHomestay) =>
    setAsk({
      title: 'Ẩn homestay',
      about: (
        <>
          <p className="font-semibold text-ink">{h.name}</p>
          <p>
            {h.province} · {h.host.name}
          </p>
          <p className="mt-1">Khách không tìm thấy và không đặt được nữa. Chủ nhà sẽ thấy lý do.</p>
          <UpcomingBookings filter={`homestayId=${h.id}`} consequence="Các đơn này vẫn giữ nguyên; khách thấy báo ở “Đơn của tôi” và hủy được ngay." />
        </>
      ),
      confirm: 'Ẩn homestay',
      reasons: ['Ảnh sai sự thật', 'Bị phản ánh nhiều', 'Vi phạm chính sách'],
      onConfirm: (reason) => action.run(`/admin/homestays/${h.id}/hide`, `Đã ẩn ${h.name}`, { reason }),
    })

  return (
    <div>
      <PageTitle>Homestay</PageTitle>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-[1fr_11rem_11rem]">
        <SearchInput className="max-sm:col-span-2" label="Tìm homestay" placeholder="Tên homestay hoặc chủ nhà" value={filters.q} onSearch={(q) => setFilters({ q })} />
        <Select aria-label="Trạng thái" value={filters.state} onChange={(e) => setFilters({ state: e.target.value })}>
          <option value="">Mọi trạng thái</option>
          {Object.entries(STATES).map(([v, s]) => (
            <option key={v} value={v}>
              {s.label}
            </option>
          ))}
        </Select>
        <Select aria-label="Tỉnh" value={filters.province} onChange={(e) => setFilters({ province: e.target.value })}>
          <option value="">Mọi tỉnh</option>
          {PROVINCES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </Select>
      </div>

      <AdminTable
        list={list}
        unit="homestay"
        empty="Không có homestay nào phù hợp."
        headers={['Tên', 'Chủ nhà', 'Tỉnh', 'Phòng', 'Đánh giá', 'Trạng thái', '']}
      >
        {(homestays) =>
          homestays.map((h) => {
            const st = STATES[h.state]
            return (
              <tr key={h.id}>
                <td className="font-medium max-lg:basis-full">
                  <Link to={`/homestays/${h.id}`} className="hover:underline" title={`Tạo ${formatDate(h.createdAt)}`}>
                    {h.name}
                  </Link>
                </td>
                <td className="text-muted">
                  <Link to={`/admin/users?q=${encodeURIComponent(h.host.email)}`} className="hover:text-navy-900 hover:underline" title={h.host.email}>
                    {h.host.name}
                  </Link>
                  {h.host.status === 'locked' && (
                    <Badge tone="rose" className="ml-1">
                      Bị khóa
                    </Badge>
                  )}
                </td>
                <td className="whitespace-nowrap text-muted">{h.province}</td>
                <td className="tabular-nums text-muted">
                  {h.roomCount}
                  <span className="lg:hidden"> phòng</span>
                </td>
                <td className="whitespace-nowrap tabular-nums">
                  {h.rating === null ? (
                    <span className="text-faint">—</span>
                  ) : (
                    <>
                      <span className={h.rating < 3 ? 'font-semibold text-rose-700' : ''}>★ {formatRating(h.rating)}</span>
                      <span className="text-xs text-muted"> ({h.reviewCount})</span>
                    </>
                  )}
                </td>
                <td>
                  {h.state === 'published' ? <NormalState>{st.label}</NormalState> : <Badge tone={st.tone}>{st.label}</Badge>}
                  {h.adminHiddenReason && <p className="mt-1 max-w-56 text-xs text-muted">{h.adminHiddenReason}</p>}
                </td>
                <td className="text-right max-lg:ml-auto">
                  {h.state === 'admin_hidden' ? (
                    <RowAction disabled={action.pending} onClick={() => action.run(`/admin/homestays/${h.id}/unhide`, `${h.name} đã hiện lại`)}>
                      Hiện lại
                    </RowAction>
                  ) : (
                    h.state !== 'deleted' && (
                      <RowAction danger disabled={action.pending} onClick={() => hide(h)}>
                        Ẩn
                      </RowAction>
                    )
                  )}
                </td>
              </tr>
            )
          })
        }
      </AdminTable>
      {ask && <ReasonDialog request={ask} onClose={() => setAsk(null)} />}
      <Toast notice={action.notice} onClose={action.dismiss} />
    </div>
  )
}
