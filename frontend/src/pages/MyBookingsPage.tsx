import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Badge, Button, Card, PageTitle } from '../components/ui'
import { ApiError, apiFetch, errorMessage } from '../lib/api'
import { STATUS_LABELS, STATUS_TONES, formatDate, formatVnd } from '../lib/format'
import type { Booking } from '../lib/types'

const CANCELLABLE = new Set(['pending', 'confirmed'])

export default function MyBookingsPage() {
  const qc = useQueryClient()
  const bookings = useQuery({ queryKey: ['bookings', 'mine'], queryFn: () => apiFetch<Booking[]>('/bookings/mine?limit=50') })
  const [confirming, setConfirming] = useState<number | null>(null)
  const [awaitingHost, setAwaitingHost] = useState<Set<number>>(new Set())
  const [error, setError] = useState<string | null>(null)

  const cancel = useMutation({
    mutationFn: (id: number) => apiFetch<{ status: string }>(`/bookings/${id}/cancel`, { method: 'POST', json: {} }),
    onSuccess: (res, id) => {
      setConfirming(null)
      if (res.data.status === 'pending_approval') setAwaitingHost((s) => new Set(s).add(id))
      qc.invalidateQueries({ queryKey: ['bookings', 'mine'] })
    },
    onError: (e, id) => {
      setConfirming(null)
      if (e instanceof ApiError && e.code === 'APPROVAL_PENDING') setAwaitingHost((s) => new Set(s).add(id))
      else setError(errorMessage(e))
    },
  })

  return (
    <div>
      <PageTitle>Đơn của tôi</PageTitle>
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      {bookings.isLoading && <p className="text-slate-500">Đang tải...</p>}
      {bookings.isError && <Alert>{errorMessage(bookings.error)}</Alert>}
      {bookings.data && bookings.data.data.length === 0 && (
        <p className="text-slate-600">
          Bạn chưa có đơn nào. <Link to="/" className="text-teal-700 hover:underline">Tìm phòng ngay</Link>
        </p>
      )}
      <div className="space-y-3">
        {bookings.data?.data.map((b) => (
          <Card key={b.id} className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-semibold">{b.code}</span>
                <Badge tone={STATUS_TONES[b.status]}>{STATUS_LABELS[b.status]}</Badge>
                {awaitingHost.has(b.id) && <Badge tone="amber">Chờ chủ nhà duyệt hủy</Badge>}
              </div>
              <p className="font-medium">
                {b.room?.name}
                {b.room?.homestay && (
                  <>
                    {' · '}
                    <Link to={`/homestays/${b.room.homestay.id}`} className="text-teal-700 hover:underline">
                      {b.room.homestay.name}
                    </Link>
                    <span className="text-slate-500"> ({b.room.homestay.province})</span>
                  </>
                )}
              </p>
              <p className="text-sm text-slate-600">
                {formatDate(b.checkIn)} → {formatDate(b.checkOut)} · {b.numGuests} khách
              </p>
              {b.statusReason && <p className="text-sm text-slate-500">Lý do: {b.statusReason}</p>}
            </div>
            <div className="flex flex-col items-end gap-2">
              <span className="text-lg font-semibold text-teal-800">{formatVnd(b.totalPrice)}</span>
              {CANCELLABLE.has(b.status) && !awaitingHost.has(b.id) &&
                (confirming === b.id ? (
                  <div className="flex gap-2">
                    <Button variant="secondary" onClick={() => setConfirming(null)}>
                      Không
                    </Button>
                    <Button variant="danger" disabled={cancel.isPending} onClick={() => cancel.mutate(b.id)}>
                      Xác nhận hủy
                    </Button>
                  </div>
                ) : (
                  <Button variant="secondary" onClick={() => setConfirming(b.id)}>
                    Hủy đơn
                  </Button>
                ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  )
}
