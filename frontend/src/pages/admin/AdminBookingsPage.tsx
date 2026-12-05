import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Fragment, useState } from 'react'
import { ADMIN_PAGE_SIZE, Pager, useAdminAction } from '../../components/admin/shared'
import { Badge, Button, Card, Input, PageAlert, PageTitle, QueryStatus, Select } from '../../components/ui'
import { apiFetch } from '../../lib/api'
import { askRequiredReason } from '../../lib/ask'
import { STATUS_LABELS, STATUS_TONES, formatDate, formatDateTime, formatVnd } from '../../lib/format'
import type { AdminBooking, BookingStatus } from '../../lib/types'

const CANCELLABLE: BookingStatus[] = ['pending', 'confirmed']

function Details({ b }: { b: AdminBooking }) {
  const line = (label: string, value: string | null | undefined) => (
    <p>
      <span className="text-muted">{label}: </span>
      {value || '—'}
    </p>
  )
  return (
    <div className="grid gap-1 bg-canvas p-3 text-sm sm:grid-cols-2">
      {line('Ghi chú của khách', b.note)}
      {line('Lý do trạng thái', b.statusReason)}
      {line('Đã nhận phòng lúc', b.checkedInAt ? formatDateTime(b.checkedInAt) : null)}
      {line('Đã trả phòng lúc', b.checkedOutAt ? formatDateTime(b.checkedOutAt) : null)}
      {line('Chủ nhà', `${b.room.homestay.host.name}${b.room.homestay.host.status === 'locked' ? ' (bị khóa)' : ''}`)}
      {line('Đặt lúc', formatDateTime(b.createdAt))}
    </div>
  )
}

export default function AdminBookingsPage() {
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [lockedHost, setLockedHost] = useState(false)
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<number | null>(null)
  const action = useAdminAction()

  const params = new URLSearchParams({ page: String(page), limit: String(ADMIN_PAGE_SIZE) })
  if (q.trim()) params.set('q', q.trim())
  if (status) params.set('status', status)
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  if (lockedHost) params.set('lockedHost', 'true')
  const list = useQuery({
    queryKey: ['admin', 'bookings', params.toString()],
    queryFn: () => apiFetch<AdminBooking[]>(`/admin/bookings?${params}`),
    placeholderData: keepPreviousData,
  })
  const filter = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setPage(1)
  }
  const cancel = (b: AdminBooking) => {
    const reason = askRequiredReason(`Lý do hủy đơn ${b.code}`)
    if (reason) action.run(`/admin/bookings/${b.id}/cancel`, { reason })
  }

  return (
    <div>
      <PageTitle>Đơn đặt</PageTitle>
      {action.error && <PageAlert>{action.error}</PageAlert>}
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input type="search" aria-label="Tìm đơn" placeholder="Mã đơn hoặc email khách" value={q} onChange={(e) => filter(setQ)(e.target.value)} />
        <Select aria-label="Trạng thái" value={status} onChange={(e) => filter(setStatus)(e.target.value)}>
          <option value="">Mọi trạng thái</option>
          {Object.entries(STATUS_LABELS).map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </Select>
        <label className="flex items-center gap-2 text-sm text-muted">
          Nhận phòng từ
          <Input type="date" aria-label="Nhận phòng từ" value={from} onChange={(e) => filter(setFrom)(e.target.value)} />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted">
          đến
          <Input type="date" aria-label="đến" value={to} onChange={(e) => filter(setTo)(e.target.value)} />
        </label>
      </div>
      <label className="mb-4 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={lockedHost} onChange={(e) => filter(setLockedHost)(e.target.checked)} />
        Đơn sắp tới của chủ nhà bị khóa
      </label>

      <QueryStatus query={list} />
      {list.data && list.data.data.length === 0 && <p className="text-muted">Không có đơn nào phù hợp.</p>}
      {list.data && list.data.data.length > 0 && (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="p-3 font-medium">Mã đơn</th>
                <th className="p-3 font-medium">Khách</th>
                <th className="p-3 font-medium">Homestay / phòng</th>
                <th className="p-3 font-medium">Ngày ở</th>
                <th className="p-3 font-medium">Khách</th>
                <th className="p-3 font-medium">Tổng tiền</th>
                <th className="p-3 font-medium">Trạng thái</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-mist-100">
              {list.data.data.map((b) => (
                <Fragment key={b.id}>
                  <tr className="cursor-pointer hover:bg-mist-100/50" onClick={() => setOpen(open === b.id ? null : b.id)}>
                    <td className="p-3 font-mono font-medium">{b.code}</td>
                    <td className="p-3">
                      {b.guest.name}
                      <p className="text-xs text-muted">{b.guest.email}</p>
                    </td>
                    <td className="p-3 text-muted">
                      {b.room.homestay.name} · {b.room.name}
                    </td>
                    <td className="p-3 text-muted">
                      {formatDate(b.checkIn)} → {formatDate(b.checkOut)}
                    </td>
                    <td className="p-3 text-muted">{b.numGuests}</td>
                    <td className="p-3">{formatVnd(b.totalPrice)}</td>
                    <td className="p-3">
                      <Badge tone={STATUS_TONES[b.status]}>{STATUS_LABELS[b.status]}</Badge>
                    </td>
                    <td className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                      {CANCELLABLE.includes(b.status) && (
                        <Button variant="danger" disabled={action.pending} onClick={() => cancel(b)}>
                          Hủy đơn
                        </Button>
                      )}
                    </td>
                  </tr>
                  {open === b.id && (
                    <tr>
                      <td colSpan={8}>
                        <Details b={b} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <Pager meta={list.data?.meta} page={page} onPage={setPage} />
    </div>
  )
}
