import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import StayActions from '../../components/host/StayActions'
import StayFlags from '../../components/host/StayFlags'
import { Badge, Button, Card, PageAlert, PageTitle, QueryStatus, Select } from '../../components/ui'
import { apiFetch, errorMessage } from '../../lib/api'
import { askRejectReason } from '../../lib/ask'
import { STATUS_LABELS, STATUS_TONES, formatDate, formatTime, formatVnd, todayVn } from '../../lib/format'
import type { Booking, BookingStatus } from '../../lib/types'

const FILTERS: (BookingStatus | '')[] = ['', 'pending', 'confirmed', 'checked_in', 'cancelled', 'completed', 'rejected']

export default function HostBookingsPage() {
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  // ?code= (from the overview calendar) shows that one booking whatever its status
  const code = params.get('code')
  const status = (params.get('status') ?? (code ? '' : 'pending')) as BookingStatus | ''
  const [error, setError] = useState<string | null>(null)
  // a ?code= link loads that one booking directly (it may be outside the first 50 of the list)
  const list = useQuery({
    queryKey: ['host', 'bookings', code ? `code:${code}` : status],
    queryFn: () =>
      code
        ? apiFetch<Booking>(`/bookings/${encodeURIComponent(code)}`).then((r) => ({ data: [r.data] }))
        : apiFetch<Booking[]>(`/host/bookings?limit=50${status ? `&status=${status}` : ''}`),
  })
  const today = todayVn()
  const shown = list.data?.data ?? []

  const act = useMutation({
    mutationFn: ({ id, action, reason }: { id: number; action: 'confirm' | 'reject'; reason?: string }) =>
      apiFetch<Booking>(`/bookings/${id}/${action}`, { method: 'POST', json: action === 'reject' ? (reason ? { reason } : {}) : undefined }),
    onSuccess: () => {
      setError(null)
      qc.invalidateQueries({ queryKey: ['host'] })
    },
    onError: (e) => setError(errorMessage(e)),
  })

  function reject(id: number) {
    const reason = askRejectReason()
    if (reason === null) return
    act.mutate({ id, action: 'reject', reason })
  }

  return (
    <div>
      <PageTitle
        actions={
          <Select
            aria-label="Trạng thái"
            value={status}
            onChange={(e) => setParams({ status: e.target.value })}
            className="w-44"
          >
            {FILTERS.map((s) => (
              <option key={s} value={s}>
                {s ? STATUS_LABELS[s] : 'Tất cả'}
              </option>
            ))}
          </Select>
        }
      >
        Đơn đặt phòng
      </PageTitle>
      {error && <PageAlert>{error}</PageAlert>}
      {code && (
        <p className="mb-3 text-sm text-muted">
          Đang xem đơn {code} ·{' '}
          <button type="button" className="font-semibold text-navy-900 underline" onClick={() => setParams({ status })}>
            Xem tất cả
          </button>
        </p>
      )}
      <QueryStatus query={list} />
      {list.data && shown.length === 0 && <p className="text-muted">Không có đơn nào.</p>}
      <div className="space-y-3">
        {shown.map((b) => (
          <Card key={b.id} className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-semibold">{b.code}</span>
                <Badge tone={STATUS_TONES[b.status]}>{STATUS_LABELS[b.status]}</Badge>
                <StayFlags flags={b.flags} />
              </div>
              <p className="font-medium">
                {b.room?.name}
                {b.room?.homestay ? ` · ${b.room.homestay.name}` : ''}
              </p>
              <p className="text-muted">
                {formatDate(b.checkIn)} → {formatDate(b.checkOut)} · {b.numGuests} khách
              </p>
              {b.guest && (
                <p className="text-muted">
                  Khách: {b.guest.name}
                  {b.guest.phone ? ` · ${b.guest.phone}` : ''}
                </p>
              )}
              {(b.checkedInAt || b.checkedOutAt) && (
                <p className="text-muted">
                  {b.checkedInAt && `Nhận lúc ${formatTime(b.checkedInAt)}`}
                  {b.checkedInAt && b.checkedOutAt && ' · '}
                  {b.checkedOutAt && `Trả lúc ${formatTime(b.checkedOutAt)}`}
                </p>
              )}
              {b.note && <p className="text-muted">Ghi chú: {b.note}</p>}
              {b.statusReason && <p className="text-muted">Lý do: {b.statusReason}</p>}
            </div>
            <div className="flex flex-col items-end gap-2">
              <span className="text-lg font-semibold text-navy-900">{formatVnd(b.totalPrice)}</span>
              {b.status === 'pending' && (
                <div className="flex gap-2">
                  <Button disabled={act.isPending} onClick={() => act.mutate({ id: b.id, action: 'confirm' })}>
                    Xác nhận
                  </Button>
                  <Button variant="secondary" disabled={act.isPending} onClick={() => reject(b.id)}>
                    Từ chối
                  </Button>
                </div>
              )}
              <StayActions booking={b} today={today} onError={setError} />
            </div>
          </Card>
        ))}
      </div>
    </div>
  )
}
