import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, MessageSquareText, Phone } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import FilterTabs from '../../components/host/FilterTabs'
import StayActions, { type ActionResult } from '../../components/host/StayActions'
import { stayTiming } from '../../components/host/stayTiming'
import { Badge, Button, Card, Input, PageAlert, PageTitle, QueryStatus } from '../../components/ui'
import { apiFetch, errorMessage } from '../../lib/api'
import { askRejectReason } from '../../lib/ask'
import { STATUS_LABELS, STATUS_TONES, formatDayMonth, formatTime, formatVnd, nightsBetween, todayVn } from '../../lib/format'
import { queryKeys } from '../../lib/queryKeys'
import type { Booking, BookingStatus } from '../../lib/types'

const STATUSES = ['pending', 'confirmed', 'checked_in', 'completed', 'cancelled', 'rejected'] as const
/** Still to be dealt with: the soonest arrival goes first. Closed bookings show the latest first. */
const OPEN: string[] = ['pending', 'confirmed', 'checked_in']
const API_PAGE = 50
const SHOW_STEP = 20

/** Every booking of the host, so the counts, the search and the order cover all of them (the API gives 50 at a time). */
async function fetchAllBookings(): Promise<Booking[]> {
  const page = (n: number) => apiFetch<Booking[]>(`/host/bookings?limit=${API_PAGE}&page=${n}`)
  const first = await page(1)
  const pages = Math.ceil((first.meta?.total ?? 0) / API_PAGE)
  const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, i) => page(i + 2)))
  const all = [first, ...rest].flatMap((r) => r.data)
  return [...new Map(all.map((b) => [b.id, b])).values()]
}

/** Lower case without Vietnamese accents, so "duc" finds "Đức". */
const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')

const matches = (b: Booking, needle: string) =>
  [b.code, b.guest?.name, b.guest?.phone, b.room?.name, b.room?.homestay?.name].some((s) => s && fold(s).includes(needle))

/** One booking: guest, dates, room and price side by side on desktop, stacked on phones. */
function BookingCard({
  b,
  today,
  showStatus,
  busy,
  onDecide,
  onResult,
}: {
  b: Booking
  today: string
  showStatus: boolean
  busy: boolean
  onDecide: (b: Booking, action: 'confirm' | 'reject') => void
  onResult: (r: ActionResult) => void
}) {
  const timing = stayTiming(b, today)
  return (
    <Card className="grid gap-x-6 gap-y-2 text-sm lg:grid-cols-[14rem_16rem_minmax(0,1fr)_15rem]">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 lg:block lg:space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-base font-semibold text-navy-900">{b.guest?.name ?? b.code}</span>
          {showStatus && <Badge tone={STATUS_TONES[b.status]}>{STATUS_LABELS[b.status]}</Badge>}
        </div>
        {b.guest?.phone && (
          <a href={`tel:${b.guest.phone}`} className="inline-flex items-center gap-1 font-medium text-ocean-500">
            <Phone aria-hidden className="size-3.5" />
            {b.guest.phone}
          </a>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 lg:block lg:space-y-1">
        <p className="flex items-center gap-1.5 text-base font-semibold text-navy-900">
          {formatDayMonth(b.checkIn)}
          <ArrowRight aria-hidden className="size-3.5 shrink-0 text-faint" />
          {formatDayMonth(b.checkOut)}
          {timing && (
            <Badge tone={timing.tone} className="ml-1">
              {timing.label}
            </Badge>
          )}
        </p>
        <p className="text-muted">
          {nightsBetween(b.checkIn, b.checkOut)} đêm · {b.numGuests} khách
        </p>
      </div>
      <div className="min-w-0 space-y-1">
        <p className="font-medium text-ink">{b.room?.name}</p>
        <p className="text-muted">{b.room?.homestay?.name}</p>
        {b.note && (
          <p className="flex items-start gap-1.5 text-ink">
            <MessageSquareText aria-hidden className="mt-0.5 size-4 shrink-0 text-ocean-500" />
            {b.note}
          </p>
        )}
        {(b.checkedInAt || b.checkedOutAt) && (
          <p className="text-muted">
            {b.checkedInAt && `Nhận lúc ${formatTime(b.checkedInAt)}`}
            {b.checkedInAt && b.checkedOutAt && ' · '}
            {b.checkedOutAt && `Trả lúc ${formatTime(b.checkedOutAt)}`}
          </p>
        )}
        {b.statusReason && <p className="text-muted">Lý do: {b.statusReason}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 lg:flex-col lg:items-end lg:justify-start">
        <p className="flex items-baseline gap-2 lg:flex-row-reverse">
          <span className="text-lg font-semibold text-navy-900">{formatVnd(b.totalPrice)}</span>
          <span className="font-mono text-xs text-faint">{b.code}</span>
        </p>
        {b.status === 'pending' && (
          <div className="flex gap-2">
            <Button disabled={busy} onClick={() => onDecide(b, 'confirm')}>
              Xác nhận
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => onDecide(b, 'reject')}>
              Từ chối
            </Button>
          </div>
        )}
        <StayActions booking={b} today={today} onResult={onResult} />
      </div>
    </Card>
  )
}

export default function HostBookingsPage() {
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  // ?code= comes from the overview calendar: it is a search for that one booking
  const q = params.get('q') ?? params.get('code') ?? ''
  const [result, setResult] = useState<ActionResult>({})
  const [limit, setLimit] = useState(SHOW_STEP)
  const list = useQuery({ queryKey: queryKeys.hostBookings, queryFn: fetchAllBookings })
  const today = todayVn()

  const found = (list.data ?? []).filter((b) => matches(b, fold(q.trim())))
  const count = (s: BookingStatus) => found.filter((b) => b.status === s).length
  // without a chosen tab: search everything, else what needs an answer, else what comes next
  const status = (params.get('status') ?? (q ? '' : count('pending') > 0 ? 'pending' : 'confirmed')) as BookingStatus | ''
  const rows = status ? found.filter((b) => b.status === status) : found
  const shown = OPEN.includes(status) ? [...rows].sort((a, b) => a.checkIn.localeCompare(b.checkIn)) : rows

  const act = useMutation({
    mutationFn: ({ id, action, reason }: { id: number; action: 'confirm' | 'reject'; reason?: string }) =>
      apiFetch<Booking>(`/bookings/${id}/${action}`, { method: 'POST', json: action === 'reject' ? (reason ? { reason } : {}) : undefined }),
    onSuccess: ({ data }, { action }) => {
      setResult({ done: `${action === 'confirm' ? 'Đã xác nhận' : 'Đã từ chối'} đơn ${data.code}.` })
      return qc.invalidateQueries({ queryKey: queryKeys.allHost })
    },
    onError: (e) => setResult({ error: errorMessage(e) }),
  })

  function decide(b: Booking, action: 'confirm' | 'reject') {
    const reason = action === 'reject' ? askRejectReason() : undefined
    if (reason === null) return
    act.mutate({ id: b.id, action, reason })
  }

  function show(next: { status?: string; q?: string }) {
    setResult({})
    setLimit(SHOW_STEP)
    setParams(next, { replace: true })
  }

  return (
    <div>
      <PageTitle
        actions={
          <Input
            type="search"
            aria-label="Tìm đơn"
            placeholder="Tên, số điện thoại, mã đơn, phòng"
            value={q}
            onChange={(e) => show(e.target.value ? { q: e.target.value } : {})}
            className="sm:w-80"
          />
        }
      >
        Đơn đặt phòng
      </PageTitle>
      <FilterTabs
        label="Trạng thái"
        options={[
          ...STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s], count: count(s), alert: s === 'pending' })),
          { value: '' as const, label: 'Tất cả', count: found.length },
        ]}
        value={status}
        onChange={(s) => show(q ? { status: s, q } : { status: s })}
      />
      {result.done && <PageAlert tone="success">{result.done}</PageAlert>}
      {result.error && <PageAlert>{result.error}</PageAlert>}
      <QueryStatus query={list} />
      {list.data && shown.length === 0 && (
        <Card className="py-10 text-center text-muted">
          {q ? `Không tìm thấy đơn nào khớp “${q}”.` : status === 'pending' ? 'Không có đơn nào chờ xác nhận.' : 'Không có đơn nào.'}
          {(q || status) && (
            <button type="button" className="ml-2 font-semibold text-navy-900 underline" onClick={() => show({ status: '' })}>
              Xem tất cả đơn
            </button>
          )}
        </Card>
      )}
      <div className="space-y-3">
        {shown.slice(0, limit).map((b) => (
          <BookingCard key={b.id} b={b} today={today} showStatus={status === ''} busy={act.isPending} onDecide={decide} onResult={setResult} />
        ))}
      </div>
      {shown.length > limit && (
        <div className="mt-4 text-center">
          <Button variant="secondary" onClick={() => setLimit(limit + SHOW_STEP)}>
            Xem thêm ({shown.length - limit})
          </Button>
        </div>
      )}
    </div>
  )
}
