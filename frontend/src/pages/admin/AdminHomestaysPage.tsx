import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ADMIN_PAGE_SIZE, Pager, useAdminAction } from '../../components/admin/shared'
import { Badge, Button, Card, Input, PageAlert, PageTitle, QueryStatus, Select } from '../../components/ui'
import { apiFetch } from '../../lib/api'
import { askRequiredReason } from '../../lib/ask'
import { PROVINCES, formatDate, formatRating } from '../../lib/format'
import type { AdminHomestay, AdminHomestayState } from '../../lib/types'

const STATES: Record<AdminHomestayState, { label: string; tone: 'emerald' | 'amber' | 'rose' | 'slate' }> = {
  published: { label: 'Đang đăng', tone: 'emerald' },
  pending_review: { label: 'Chờ duyệt', tone: 'amber' },
  admin_hidden: { label: 'Admin đã ẩn', tone: 'rose' },
  deleted: { label: 'Chủ nhà đã xóa', tone: 'slate' },
}

export default function AdminHomestaysPage() {
  const [q, setQ] = useState('')
  const [state, setState] = useState('')
  const [province, setProvince] = useState('')
  const [page, setPage] = useState(1)
  const action = useAdminAction()

  const params = new URLSearchParams({ page: String(page), limit: String(ADMIN_PAGE_SIZE) })
  if (q.trim()) params.set('q', q.trim())
  if (state) params.set('state', state)
  if (province) params.set('province', province)
  const list = useQuery({
    queryKey: ['admin', 'homestays', params.toString()],
    queryFn: () => apiFetch<AdminHomestay[]>(`/admin/homestays?${params}`),
    placeholderData: keepPreviousData,
  })
  const filter = (set: (v: string) => void) => (v: string) => {
    set(v)
    setPage(1)
  }
  const hide = (h: AdminHomestay) => {
    const reason = askRequiredReason(`Lý do ẩn homestay "${h.name}"`)
    if (reason) action.run(`/admin/homestays/${h.id}/hide`, { reason })
  }

  return (
    <div>
      <PageTitle>Homestay</PageTitle>
      {action.error && <PageAlert>{action.error}</PageAlert>}
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Input type="search" aria-label="Tìm homestay" placeholder="Tìm theo tên homestay" value={q} onChange={(e) => filter(setQ)(e.target.value)} />
        <Select aria-label="Trạng thái" value={state} onChange={(e) => filter(setState)(e.target.value)}>
          <option value="">Mọi trạng thái</option>
          {Object.entries(STATES).map(([v, s]) => (
            <option key={v} value={v}>
              {s.label}
            </option>
          ))}
        </Select>
        <Select aria-label="Tỉnh" value={province} onChange={(e) => filter(setProvince)(e.target.value)}>
          <option value="">Mọi tỉnh</option>
          {PROVINCES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </Select>
      </div>

      <QueryStatus query={list} />
      {list.data && list.data.data.length === 0 && <p className="text-muted">Không có homestay nào phù hợp.</p>}
      {list.data && list.data.data.length > 0 && (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="p-3 font-medium">Tên</th>
                <th className="p-3 font-medium">Chủ nhà</th>
                <th className="p-3 font-medium">Tỉnh</th>
                <th className="p-3 font-medium">Phòng</th>
                <th className="p-3 font-medium">Đánh giá</th>
                <th className="p-3 font-medium">Trạng thái</th>
                <th className="p-3 font-medium">Ngày tạo</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-mist-100">
              {list.data.data.map((h) => {
                const st = STATES[h.state]
                return (
                  <tr key={h.id}>
                    <td className="p-3 font-medium">
                      <Link to={`/homestays/${h.id}`} className="hover:underline">
                        {h.name}
                      </Link>
                    </td>
                    <td className="p-3 text-muted">
                      {h.host.name}
                      {h.host.status === 'locked' && (
                        <span className="ml-1">
                          <Badge tone="rose">Bị khóa</Badge>
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-muted">{h.province}</td>
                    <td className="p-3 text-muted">{h.roomCount}</td>
                    <td className="p-3 text-muted">{h.rating === null ? '—' : `${formatRating(h.rating)} (${h.reviewCount})`}</td>
                    <td className="p-3">
                      <Badge tone={st.tone}>{st.label}</Badge>
                      {h.adminHiddenReason && <p className="mt-1 text-xs text-muted">{h.adminHiddenReason}</p>}
                    </td>
                    <td className="p-3 text-muted">{formatDate(h.createdAt)}</td>
                    <td className="p-3 text-right">
                      {h.state === 'admin_hidden' ? (
                        <Button variant="secondary" disabled={action.pending} onClick={() => action.run(`/admin/homestays/${h.id}/unhide`)}>
                          Bỏ ẩn
                        </Button>
                      ) : (
                        h.state !== 'deleted' && (
                          <Button variant="danger" disabled={action.pending} onClick={() => hide(h)}>
                            Ẩn
                          </Button>
                        )
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </Card>
      )}
      <Pager meta={list.data?.meta} page={page} onPage={setPage} />
    </div>
  )
}
