import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, MapPin, Users } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import DucAvatar from '../chat/DucAvatar'
import SafeImage from '../components/SafeImage'
import { Badge, Button, PageAlert, PageTitle, QueryStatus } from '../components/ui'
import { ApiError, apiFetch, errorMessage } from '../lib/api'
import { STATUS_LABELS, STATUS_TONES, formatDate, formatVnd } from '../lib/format'
import type { Booking } from '../lib/types'

const CANCELLABLE = new Set(['pending', 'confirmed'])

/** "Hủy đơn" button; after one click it asks again before cancelling. */
function CancelControls({ asking, busy, onAsk, onBack, onConfirm }: { asking: boolean; busy: boolean; onAsk: () => void; onBack: () => void; onConfirm: () => void }) {
  if (!asking) {
    return (
      <Button variant="secondary" onClick={onAsk}>
        Hủy đơn
      </Button>
    )
  }
  return (
    <div className="flex gap-2">
      <Button variant="secondary" onClick={onBack}>
        Không
      </Button>
      <Button variant="danger" disabled={busy} onClick={onConfirm}>
        Xác nhận hủy
      </Button>
    </div>
  )
}

export default function MyBookingsPage() {
  const qc = useQueryClient()
  const bookings = useQuery({ queryKey: ['bookings', 'mine'], queryFn: () => apiFetch<Booking[]>('/bookings/mine?limit=50') })
  const [confirming, setConfirming] = useState<number | null>(null)
  const [awaitingHost, setAwaitingHost] = useState<Set<number>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const markAwaitingHost = (id: number) => setAwaitingHost((s) => new Set(s).add(id))

  const cancel = useMutation({
    mutationFn: (id: number) => apiFetch<{ status: string }>(`/bookings/${id}/cancel`, { method: 'POST', json: {} }),
    onSuccess: (res, id) => {
      setConfirming(null)
      if (res.data.status === 'pending_approval') markAwaitingHost(id)
      qc.invalidateQueries({ queryKey: ['bookings', 'mine'] })
    },
    onError: (e, id) => {
      setConfirming(null)
      if (e instanceof ApiError && e.code === 'APPROVAL_PENDING') markAwaitingHost(id)
      else setError(errorMessage(e))
    },
  })

  return (
    <div>
      <PageTitle>Đơn của tôi</PageTitle>
      {error && <PageAlert>{error}</PageAlert>}
      <QueryStatus query={bookings} />
      {bookings.data && bookings.data.data.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-line bg-white px-6 py-12 text-center">
          <DucAvatar size={80} />
          <p className="font-display text-xl font-bold text-navy-900">Bạn chưa có chuyến đi nào</p>
          <p className="text-sm text-muted">Chọn một điểm đến, Đức sẽ giúp bạn tìm chỗ ở ưng ý.</p>
          <Link to="/" className="rounded-xl bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-700">
            Tìm homestay
          </Link>
        </div>
      )}
      <div className="space-y-4">
        {bookings.data?.data.map((b) => (
          <article key={b.id} className="flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_4px_20px_-8px_rgba(11,42,91,0.12)] sm:flex-row">
            <SafeImage src={b.room?.coverImage} alt={b.room?.name ?? b.code} className="h-40 sm:h-auto sm:w-48 sm:shrink-0" />
            <div className="flex flex-1 flex-wrap items-start justify-between gap-4 p-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-navy-900">{b.code}</span>
                  <Badge tone={STATUS_TONES[b.status]}>{STATUS_LABELS[b.status]}</Badge>
                  {awaitingHost.has(b.id) && <Badge tone="amber">Chờ chủ nhà duyệt hủy</Badge>}
                </div>
                <p className="font-semibold text-ink">
                  {b.room?.name}
                  {b.room?.homestay && (
                    <>
                      {' · '}
                      <Link to={`/homestays/${b.room.homestay.id}`} className="text-ocean-500 hover:underline">
                        {b.room.homestay.name}
                      </Link>
                      <span className="inline-flex items-center gap-0.5 text-muted">
                        {' '}
                        <MapPin aria-hidden className="size-3.5" strokeWidth={1.8} />
                        {b.room.homestay.province}
                      </span>
                    </>
                  )}
                </p>
                <p className="flex flex-wrap items-center gap-3 text-sm text-muted">
                  <span className="flex items-center gap-1">
                    <CalendarDays aria-hidden className="size-4" strokeWidth={1.8} />
                    {formatDate(b.checkIn)} → {formatDate(b.checkOut)}
                  </span>
                  <span className="flex items-center gap-1">
                    <Users aria-hidden className="size-4" strokeWidth={1.8} />
                    {b.numGuests} khách
                  </span>
                </p>
                {b.statusReason && <p className="text-sm text-faint">Lý do: {b.statusReason}</p>}
              </div>
              <div className="flex flex-col items-end gap-2">
                <span className="text-lg font-bold text-navy-900">{formatVnd(b.totalPrice)}</span>
                {CANCELLABLE.has(b.status) && !awaitingHost.has(b.id) && (
                  <CancelControls
                    asking={confirming === b.id}
                    busy={cancel.isPending}
                    onAsk={() => setConfirming(b.id)}
                    onBack={() => setConfirming(null)}
                    onConfirm={() => cancel.mutate(b.id)}
                  />
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
