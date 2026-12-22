import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AdminTable, Pager, RowAction } from '../../components/admin/shared'
import { useAdminAction, useAdminList } from '../../components/admin/useAdmin'
import { Badge, PageAlert, PageTitle, Select } from '../../components/ui'
import { askRequiredReason } from '../../lib/ask'
import { formatDate } from '../../lib/format'
import type { AdminReview } from '../../lib/types'

export default function AdminReviewsPage() {
  const [params] = useSearchParams() // the overview links here with ?rating=1&visibility=visible
  const [rating, setRating] = useState(params.get('rating') ?? '')
  const [visibility, setVisibility] = useState(params.get('visibility') ?? '')
  const { list, page, setPage, filter } = useAdminList<AdminReview>('reviews', { rating, visibility })
  const action = useAdminAction()

  const hide = (r: AdminReview) => {
    const reason = askRequiredReason('Lý do ẩn đánh giá')
    if (reason) action.run(`/admin/reviews/${r.id}/hide`, { reason })
  }

  return (
    <div>
      <PageTitle>Đánh giá</PageTitle>
      {action.error && <PageAlert>{action.error}</PageAlert>}
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Select aria-label="Số sao" value={rating} onChange={(e) => filter(setRating)(e.target.value)}>
          <option value="">Mọi số sao</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {n} sao
            </option>
          ))}
        </Select>
        <Select aria-label="Hiển thị" value={visibility} onChange={(e) => filter(setVisibility)(e.target.value)}>
          <option value="">Đang hiện & đã ẩn</option>
          <option value="visible">Đang hiện</option>
          <option value="hidden">Đã ẩn</option>
        </Select>
      </div>

      <AdminTable list={list} empty="Không có đánh giá nào phù hợp." headers={['Sao', 'Nội dung', 'Khách', 'Homestay', 'Ngày', 'Trạng thái', '']}>
        {(reviews) =>
          reviews.map((r) => (
            <tr key={r.id}>
              <td className={`whitespace-nowrap px-3 py-2.5 font-semibold tabular-nums ${r.rating <= 2 ? 'text-rose-700' : 'text-amber-600'}`}>{r.rating} ★</td>
              <td className="min-w-44 max-w-sm px-3 py-2.5">
                <p className="line-clamp-2" title={r.comment}>
                  {r.comment}
                </p>
              </td>
              <td className="max-w-36 px-3 py-2.5 text-muted">
                <p className="truncate">{r.guest.name}</p>
                <p className="truncate text-xs" title={r.guest.email}>
                  {r.guest.email}
                </p>
              </td>
              <td className="max-w-36 px-3 py-2.5 text-muted">
                <Link to={`/homestays/${r.homestay.id}`} className="block truncate text-ink hover:underline" title={r.homestay.name}>
                  {r.homestay.name}
                </Link>
                <p className="truncate text-xs" title={r.room.name}>
                  {r.room.name}
                </p>
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-muted">{formatDate(r.createdAt)}</td>
              <td className="whitespace-nowrap px-3 py-2.5">
                {r.hiddenAt ? (
                  <>
                    <Badge tone="rose">Đã ẩn</Badge>
                    <p className="mt-1 max-w-40 whitespace-normal text-xs text-muted">{r.hiddenReason}</p>
                  </>
                ) : (
                  <Badge tone="emerald">Đang hiện</Badge>
                )}
              </td>
              <td className="px-3 py-2.5 text-right">
                {r.hiddenAt ? (
                  <RowAction disabled={action.pending} onClick={() => action.run(`/admin/reviews/${r.id}/unhide`)}>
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
      <Pager meta={list.data?.meta} page={page} onPage={setPage} />
    </div>
  )
}
