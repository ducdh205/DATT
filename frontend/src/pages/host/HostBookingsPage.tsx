import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Phone } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import FilterTabs from '../../components/host/FilterTabs'
import StayActions from '../../components/host/StayActions'
import StayFlags from '../../components/host/StayFlags'
import { Badge, Button, Card, PageAlert, PageTitle, QueryStatus } from '../../components/ui'
import { apiFetch, errorMessage } from '../../lib/api'
import { askRejectReason } from '../../lib/ask'
import { STATUS_LABELS, STATUS_TONES, formatDayMonth, formatTime, formatVnd, nightsBetween, todayVn } from '../../lib/format'
import type { Booking, BookingStatus } from '../../lib/types'

const FILTERS: { value: BookingStatus | ''; label: string }[] = [
  ...(['pending', 'confirmed', 'checked_in', 'completed', 'cancelled', 'rejected'] as const).map((s) => ({ value: s, label: STATUS_LABELS[s] })),
  { value: '', label: 'Tất cả' },
]

export default function HostBookingsPage() {
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  // ?code= (from the overview calendar) shows that one booking whatever its status
  const code = params.get('code')
  const status = (params.get('status') ?? (code ? '' : 'pending')) as BookingStatus | ''
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  // a ?code= link loads that one booking directly (it may be outside the first 50 of the list)
  const list = useQuery({
    queryKey: ['host', 'bookings', code ? `code:${code}` : status],
    queryFn: () =>
      code
        ? apiFetch<Booking>(`/bookings/${encodeURIComponent(code)}`).then((r) => ({ data: [r.data] }))
        : apiFetch<Booking[]>(`/host/bookings?limit=50${status ? `&status=${status}` : ''}`),
  })
  const today = todayVn()
  const rows = list.data?.data ?? []
  // waiting requests: the soonest arrival is the most urgent, so it goes first
  const shown = status === 'pending' ? [...rows].sort((a, b) => a.checkIn.localeCompare(b.checkIn)) : rows

  const act = useMutation({
    mutationFn: ({ id, action, reason }: { id: number; action: 'confirm' | 'reject'; reason?: string }) =>
      apiFetch<Booking>(`/bookings/${id}/${action}`, { method: 'POST', json: action === 'reject' ? (reason ? { reason } : {}) : undefined }),
    onSuccess: ({ data }, { action }) => {
      setError(null)
      setDone(`${action === 'confirm' ? 'Đã xác nhận' : 'Đã từ chối'} đơn ${data.code}.`)
      qc.invalidateQueries({ queryKey: ['host'] })
    },
    onError: (e) => {
      setDone(null)
      setError(errorMessage(e))
    },
  })

  function reject(id: number) {
    const reason = askRejectReason()
    if (reason === null) return
    act.mutate({ id, action: 'reject', reason })
  }

  return (
    <div>
      <PageTitle>Đơn đặt phòng</PageTitle>
      <FilterTabs
        label="Trạng thái"
        options={FILTERS}
        value={code ? ('' as const) : status}
        onChange={(s) => {
          setDone(null)
          setParams({ status: s })
        }}
      />
      {done && <PageAlert tone="success">{done}</PageAlert>}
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
      {list.data && shown.length === 0 && (
        <Card className="py-10 text-center text-muted">
          {status === 'pending' ? 'Không có đơn nào chờ duyệt.' : 'Không có đơn nào.'}
          {status && (
            <button type="button" className="ml-2 font-semibold text-navy-900 underline" onClick={() => setParams({ status: '' })}>
              Xem tất cả đơn
            </button>
          )}
        </Card>
      )}
      <div className="space-y-3">
        {shown.map((b) => (
          <Card key={b.id} className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-1 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-semibold text-navy-900">{b.guest?.name ?? b.code}</span>
                <Badge tone={STATUS_TONES[b.status]}>{STATUS_LABELS[b.status]}</Badge>
                <StayFlags flags={b.flags} />
              </div>
              <p className="font-medium">
                {formatDayMonth(b.checkIn)} → {formatDayMonth(b.checkOut)} · {nightsBetween(b.checkIn, b.checkOut)} đêm · {b.numGuests} khách
              </p>
              <p className="text-muted">
                {b.room?.name}
                {b.room?.homestay ? ` · ${b.room.homestay.name}` : ''}
              </p>
              {b.guest?.phone && (
                <a href={`tel:${b.guest.phone}`} className="inline-flex items-center gap-1 font-medium text-ocean-500">
                  <Phone aria-hidden className="size-3.5" />
                  {b.guest.phone}
                </a>
              )}
              {(b.checkedInAt || b.checkedOutAt) && (
                <p className="text-muted">
                  {b.checkedInAt && `Nhận lúc ${formatTime(b.checkedInAt)}`}
                  {b.checkedInAt && b.checkedOutAt && ' · '}
                  {b.checkedOutAt && `Trả lúc ${formatTime(b.checkedOutAt)}`}
                </p>
              )}
              {b.note && <p className="rounded-lg bg-mist-100 px-2 py-1 text-ink">“{b.note}”</p>}
              {b.statusReason && <p className="text-muted">Lý do: {b.statusReason}</p>}
              <p className="font-mono text-xs text-faint">{b.code}</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-col sm:items-end">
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
