import { Fragment, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AdminTable, Pager, RowAction } from '../../components/admin/shared'
import { useAdminAction, useAdminList } from '../../components/admin/useAdmin'
import { Badge, Input, PageAlert, PageTitle, Select } from '../../components/ui'
import { askRequiredReason } from '../../lib/ask'
import { STATUS_LABELS, STATUS_TONES, formatDate, formatDateTime, formatDayMonth, formatVnd, nightsBetween } from '../../lib/format'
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
  const [params] = useSearchParams()
  const [status, setStatus] = useState(params.get('status') ?? '') // the overview links here with ?status=pending
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [lockedHost, setLockedHost] = useState(false)
  const [open, setOpen] = useState<number | null>(null)
  const { list, page, setPage, filter } = useAdminList<AdminBooking>('bookings', {
    q: q.trim(),
    status,
    from,
    to,
    lockedHost: lockedHost ? 'true' : '',
  })
  const action = useAdminAction()

  const cancel = (b: AdminBooking) => {
    const reason = askRequiredReason(`Lý do hủy đơn ${b.code}`)
    if (reason) action.run(`/admin/bookings/${b.id}/cancel`, { reason })
  }

  return (
    <div>
      <PageTitle>Đơn đặt</PageTitle>
      {action.error && <PageAlert>{action.error}</PageAlert>}
      <div className="mb-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_12rem_auto]">
        <Input type="search" aria-label="Tìm đơn" placeholder="Mã đơn hoặc email khách" value={q} onChange={(e) => filter(setQ)(e.target.value)} />
        <Select aria-label="Trạng thái" value={status} onChange={(e) => filter(setStatus)(e.target.value)}>
          <option value="">Mọi trạng thái</option>
          {Object.entries(STATUS_LABELS).map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </Select>
        <div className="flex min-w-0 items-center gap-2 text-sm text-muted sm:col-span-2 lg:col-span-1">
          <span className="whitespace-nowrap">Nhận phòng</span>
          <Input type="date" className="min-w-0 flex-1" aria-label="Nhận phòng từ" value={from} onChange={(e) => filter(setFrom)(e.target.value)} />
          <span>→</span>
          <Input type="date" className="min-w-0 flex-1" aria-label="đến" value={to} onChange={(e) => filter(setTo)(e.target.value)} />
        </div>
      </div>
      <label className="mb-4 inline-flex items-center gap-2 text-sm text-muted">
        <input type="checkbox" checked={lockedHost} onChange={(e) => filter(setLockedHost)(e.target.checked)} />
        Đơn sắp tới của chủ nhà bị khóa
      </label>

      <AdminTable
        list={list}
        empty="Không có đơn nào phù hợp."
        headers={['Mã đơn', 'Khách', 'Homestay', 'Ngày ở', 'Tổng tiền', 'Trạng thái', '']}
      >
        {(bookings) =>
          bookings.map((b) => (
            <Fragment key={b.id}>
              <tr className="cursor-pointer hover:bg-mist-100/50" onClick={() => setOpen(open === b.id ? null : b.id)}>
                <td className="px-3 py-2.5 font-mono text-xs font-medium">{b.code}</td>
                <td className="max-w-36 px-3 py-2.5">
                  <p className="truncate">{b.guest.name}</p>
                  <p className="truncate text-xs text-muted" title={b.guest.email}>
                    {b.guest.email}
                  </p>
                </td>
                <td className="max-w-36 px-3 py-2.5">
                  <p className="truncate" title={b.room.homestay.name}>
                    {b.room.homestay.name}
                  </p>
                  <p className="truncate text-xs text-muted" title={b.room.name}>
                    {b.room.name}
                  </p>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 tabular-nums" title={`${formatDate(b.checkIn)} → ${formatDate(b.checkOut)}`}>
                  {formatDayMonth(b.checkIn)} → {formatDayMonth(b.checkOut)}
                  <p className="text-xs text-muted">
                    {nightsBetween(b.checkIn, b.checkOut)} đêm · {b.numGuests} khách
                  </p>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums">{formatVnd(b.totalPrice)}</td>
                <td className="whitespace-nowrap px-3 py-2.5">
                  <Badge tone={STATUS_TONES[b.status]}>{STATUS_LABELS[b.status]}</Badge>
                </td>
                <td className="px-3 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                  {CANCELLABLE.includes(b.status) && (
                    <RowAction danger aria-label="Hủy đơn" title="Hủy đơn" disabled={action.pending} onClick={() => cancel(b)}>
                      Hủy
                    </RowAction>
                  )}
                </td>
              </tr>
              {open === b.id && (
                <tr>
                  <td colSpan={7}>
                    <Details b={b} />
                  </td>
                </tr>
              )}
            </Fragment>
          ))
        }
      </AdminTable>
      <Pager meta={list.data?.meta} page={page} onPage={setPage} />
    </div>
  )
}
