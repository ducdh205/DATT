import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ADMIN_PAGE_SIZE, Pager, useAdminAction } from '../../components/admin/shared'
import { Badge, Button, Card, PageAlert, PageTitle, QueryStatus, Select } from '../../components/ui'
import { apiFetch } from '../../lib/api'
import { askRequiredReason } from '../../lib/ask'
import { formatDate } from '../../lib/format'
import type { AdminReview } from '../../lib/types'

export default function AdminReviewsPage() {
  const [rating, setRating] = useState('')
  const [visibility, setVisibility] = useState('')
  const [page, setPage] = useState(1)
  const action = useAdminAction()

  const params = new URLSearchParams({ page: String(page), limit: String(ADMIN_PAGE_SIZE) })
  if (rating) params.set('rating', rating)
  if (visibility) params.set('visibility', visibility)
  const list = useQuery({
    queryKey: ['admin', 'reviews', params.toString()],
    queryFn: () => apiFetch<AdminReview[]>(`/admin/reviews?${params}`),
    placeholderData: keepPreviousData,
  })
  const filter = (set: (v: string) => void) => (v: string) => {
    set(v)
    setPage(1)
  }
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

      <QueryStatus query={list} />
      {list.data && list.data.data.length === 0 && <p className="text-muted">Không có đánh giá nào phù hợp.</p>}
      {list.data && list.data.data.length > 0 && (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="p-3 font-medium">Sao</th>
                <th className="p-3 font-medium">Nội dung</th>
                <th className="p-3 font-medium">Khách</th>
                <th className="p-3 font-medium">Homestay</th>
                <th className="p-3 font-medium">Ngày</th>
                <th className="p-3 font-medium">Trạng thái</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-mist-100">
              {list.data.data.map((r) => (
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
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <Pager meta={list.data?.meta} page={page} onPage={setPage} />
    </div>
  )
}
