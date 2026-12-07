import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AdminTable, Pager } from '../../components/admin/shared'
import { useAdminAction, useAdminList } from '../../components/admin/useAdmin'
import { Badge, Button, PageAlert, PageTitle, Select } from '../../components/ui'
import { askRequiredReason } from '../../lib/ask'
import { formatDate } from '../../lib/format'
import type { AdminReview } from '../../lib/types'

export default function AdminReviewsPage() {
  const [rating, setRating] = useState('')
  const [visibility, setVisibility] = useState('')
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
          <option value="">Tất cả</option>
          <option value="visible">Đang hiện</option>
          <option value="hidden">Đã ẩn</option>
        </Select>
      </div>

      <AdminTable list={list} empty="Không có đánh giá nào phù hợp." headers={['Sao', 'Nội dung', 'Khách', 'Homestay', 'Ngày', 'Trạng thái', '']}>
        {(reviews) =>
          reviews.map((r) => (
            <tr key={r.id}>
              <td className="p-3 font-semibold">{r.rating}★</td>
              <td className="max-w-sm p-3">
                <p className="line-clamp-2" title={r.comment}>
                  {r.comment}
                </p>
              </td>
              <td className="p-3 text-muted">
                {r.guest.name}
                <p className="text-xs">{r.guest.email}</p>
              </td>
              <td className="p-3 text-muted">
                <Link to={`/homestays/${r.homestay.id}`} className="hover:underline">
                  {r.homestay.name}
                </Link>
                <p className="text-xs">{r.room.name}</p>
              </td>
              <td className="p-3 text-muted">{formatDate(r.createdAt)}</td>
              <td className="p-3">
                {r.hiddenAt ? (
                  <>
                    <Badge tone="rose">Đã ẩn</Badge>
                    <p className="mt-1 text-xs text-muted">{r.hiddenReason}</p>
                  </>
                ) : (
                  <Badge tone="emerald">Đang hiện</Badge>
                )}
              </td>
              <td className="p-3 text-right">
                {r.hiddenAt ? (
                  <Button variant="secondary" disabled={action.pending} onClick={() => action.run(`/admin/reviews/${r.id}/unhide`)}>
                    Hiện lại
                  </Button>
                ) : (
                  <Button variant="danger" disabled={action.pending} onClick={() => hide(r)}>
                    Ẩn
                  </Button>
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
