import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Alert, Badge, Button, Card, PageTitle, Select } from '../../components/ui'
import { apiFetch, errorMessage } from '../../lib/api'
import { STATUS_LABELS, STATUS_TONES, formatDate, formatVnd } from '../../lib/format'
import type { Booking, BookingStatus } from '../../lib/types'

const FILTERS: (BookingStatus | '')[] = ['', 'pending', 'confirmed', 'cancelled', 'completed', 'rejected']

export default function HostBookingsPage() {
  const qc = useQueryClient()
  const [status, setStatus] = useState<BookingStatus | ''>('pending')
  const [error, setError] = useState<string | null>(null)
  const list = useQuery({
    queryKey: ['host', 'bookings', status],
    queryFn: () => apiFetch<Booking[]>(`/host/bookings?limit=50${status ? `&status=${status}` : ''}`),
  })

  const act = useMutation({
    mutationFn: ({ id, action, reason }: { id: number; action: 'confirm' | 'reject'; reason?: string }) =>
      apiFetch<Booking>(`/bookings/${id}/${action}`, { method: 'POST', json: action === 'reject' ? (reason ? { reason } : {}) : undefined }),
    onSuccess: () => {
      setError(null)
      qc.invalidateQueries({ queryKey: ['host', 'bookings'] })
    },
    onError: (e) => setError(errorMessage(e)),
  })

  function reject(id: number) {
    const reason = window.prompt('Lý do từ chối (không bắt buộc):')
    if (reason === null) return
    act.mutate({ id, action: 'reject', reason: reason.trim() || undefined })
  }

  return (
    <div>
      <PageTitle
        actions={
          <Select aria-label="Trạng thái" value={status} onChange={(e) => setStatus(e.target.value as BookingStatus | '')} className="w-44">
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
      {error && (
        <div className="mb-4">
          <Alert>{error}</Alert>
        </div>
      )}
      {list.isLoading && <p className="text-slate-500">Đang tải...</p>}
      {list.isError && <Alert>{errorMessage(list.error)}</Alert>}
      {list.data && list.data.data.length === 0 && <p className="text-slate-600">Không có đơn nào.</p>}
      <div className="space-y-3">
        {list.data?.data.map((b) => (
          <Card key={b.id} className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1 text-sm">
              <div className="flex items-center gap-2">
                <span className="font-mono font-semibold">{b.code}</span>
                <Badge tone={STATUS_TONES[b.status]}>{STATUS_LABELS[b.status]}</Badge>
              </div>
              <p className="font-medium">
                {b.room?.name}
                {b.room?.homestay ? ` · ${b.room.homestay.name}` : ''}
              </p>
              <p className="text-slate-600">
                {formatDate(b.checkIn)} → {formatDate(b.checkOut)} · {b.numGuests} khách
              </p>
              {b.guest && (
                <p className="text-slate-600">
                  Khách: {b.guest.name} ({b.guest.email})
                </p>
              )}
              {b.note && <p className="text-slate-500">Ghi chú: {b.note}</p>}
              {b.statusReason && <p className="text-slate-500">Lý do: {b.statusReason}</p>}
            </div>
            <div className="flex flex-col items-end gap-2">
              <span className="text-lg font-semibold text-teal-800">{formatVnd(b.totalPrice)}</span>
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
            </div>
          </Card>
        ))}
      </div>
    </div>
  )
}
