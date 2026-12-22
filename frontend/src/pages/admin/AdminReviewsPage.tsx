import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ReasonDialog, type ReasonRequest } from '../../components/admin/Dialog'
import { AdminTable, NormalState, RowAction, SearchInput, Toast } from '../../components/admin/shared'
import { useAdminAction, useAdminList } from '../../components/admin/useAdmin'
import { Badge, PageTitle, Select } from '../../components/ui'
import { cx } from '../../lib/cx'
import { formatDate } from '../../lib/format'
import type { AdminReview } from '../../lib/types'

/** Two lines of the comment; a click shows all of it (hover titles do not exist on a phone). */
function Comment({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  return (
    <button type="button" aria-expanded={open} title={open ? 'Thu gọn' : 'Xem đủ nội dung'} onClick={() => setOpen(!open)} className="text-left hover:text-navy-700">
      <span className={cx(!open && 'line-clamp-2')}>{text}</span>
    </button>
  )
}

export default function AdminReviewsPage() {
  const list = useAdminList<AdminReview>('/admin/reviews', ['q', 'rating', 'visibility'])
  const { filters, setFilters } = list
  const action = useAdminAction()
  const [ask, setAsk] = useState<ReasonRequest | null>(null)

  const hide = (r: AdminReview) =>
    setAsk({
      title: 'Ẩn đánh giá',
      about: (
        <>
          <p className="font-semibold text-ink">
            {r.rating} ★ · {r.guest.name} · {r.homestay.name}
          </p>
          <p className="mt-1 max-h-32 overflow-y-auto">{r.comment}</p>
        </>
      ),
      confirm: 'Ẩn đánh giá',
      reasons: ['Ngôn từ xúc phạm', 'Spam, quảng cáo', 'Sai sự thật'],
      onConfirm: (reason) => action.run(`/admin/reviews/${r.id}/hide`, 'Đã ẩn đánh giá', { reason }),
    })

  return (
    <div>
      <PageTitle>Đánh giá</PageTitle>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-[1fr_11rem_11rem]">
        <SearchInput className="max-sm:col-span-2" label="Tìm đánh giá" placeholder="Khách, homestay hoặc nội dung" value={filters.q} onSearch={(q) => setFilters({ q })} />
        <Select aria-label="Số sao" value={filters.rating} onChange={(e) => setFilters({ rating: e.target.value })}>
          <option value="">Mọi số sao</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {n} sao
            </option>
          ))}
        </Select>
        <Select aria-label="Hiển thị" value={filters.visibility} onChange={(e) => setFilters({ visibility: e.target.value })}>
          <option value="">Mọi trạng thái</option>
          <option value="visible">Đang hiện</option>
          <option value="hidden">Đã ẩn</option>
        </Select>
      </div>

      <AdminTable list={list} unit="đánh giá" empty="Không có đánh giá nào phù hợp." headers={['Sao', 'Nội dung', 'Khách', 'Homestay', 'Ngày', 'Trạng thái', '']}>
        {(reviews) =>
          reviews.map((r) => (
            <tr key={r.id} className="lg:[&>td]:align-top">
              <td className={cx('whitespace-nowrap font-semibold tabular-nums', r.rating <= 2 ? 'text-rose-700' : 'text-amber-600')}>{r.rating} ★</td>
              <td className="max-lg:order-1 max-lg:basis-full lg:w-1/3">
                <Comment text={r.comment} />
              </td>
              <td className="lg:whitespace-nowrap">
                <Link to={`/admin/users?q=${encodeURIComponent(r.guest.email)}`} className="hover:underline" title={r.guest.email}>
                  {r.guest.name}
                </Link>
              </td>
              <td className="max-lg:order-2 max-lg:basis-full lg:min-w-44">
                <Link to={`/homestays/${r.homestay.id}`} className="hover:underline">
                  {r.homestay.name}
                </Link>
                <p className="text-xs text-muted">{r.room.name}</p>
              </td>
              <td className="whitespace-nowrap tabular-nums text-muted max-lg:ml-auto">{formatDate(r.createdAt)}</td>
              <td className="max-lg:order-3">
                {r.hiddenAt ? (
                  <>
                    <Badge tone="rose">Đã ẩn</Badge>
                    <p className="mt-1 max-w-40 text-xs text-muted">{r.hiddenReason}</p>
                  </>
                ) : (
                  <NormalState>Đang hiện</NormalState>
                )}
              </td>
              <td className="text-right max-lg:order-4 max-lg:ml-auto">
                {r.hiddenAt ? (
                  <RowAction disabled={action.pending} onClick={() => action.run(`/admin/reviews/${r.id}/unhide`, 'Đánh giá đã hiện lại')}>
                    Hiện lại
                  </RowAction>
                ) : (
                  <RowAction danger disabled={action.pending} onClick={() => hide(r)}>
                    Ẩn
                  </RowAction>
                )}
              </td>
            </tr>
          ))
        }
      </AdminTable>
      {ask && <ReasonDialog request={ask} onClose={() => setAsk(null)} />}
      <Toast notice={action.notice} onClose={action.dismiss} />
    </div>
  )
}
