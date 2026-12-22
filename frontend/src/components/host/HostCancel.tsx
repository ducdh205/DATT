import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { apiFetch, errorMessage } from '../../lib/api'
import { formatDayMonth } from '../../lib/format'
import { queryKeys } from '../../lib/queryKeys'
import type { Booking } from '../../lib/types'
import { ReasonDialog, type ReasonRequest } from '../admin/Dialog'
import { Button } from '../ui'
import type { ActionResult } from './StayActions'

/** "Hủy đơn": chủ nhà không đón được khách của một đơn đã xác nhận. Qua ngày nhận phòng thì dùng "Không đến". */
export default function HostCancel({ booking, today, onResult }: { booking: Booking; today: string; onResult: (result: ActionResult) => void }) {
  const queryClient = useQueryClient()
  const [asking, setAsking] = useState(false)
  const cancel = useMutation({
    mutationFn: (reason: string) => apiFetch<Booking>(`/bookings/${booking.id}/host-cancel`, { method: 'POST', json: { reason } }),
    onSuccess: () => {
      onResult({ done: `Đã hủy đơn ${booking.code}.` })
      queryClient.invalidateQueries({ queryKey: queryKeys.allApprovals })
      return queryClient.invalidateQueries({ queryKey: queryKeys.allHost })
    },
    onError: (error) => onResult({ error: errorMessage(error) }),
  })
  if (booking.status !== 'confirmed' || today > booking.checkIn) return null

  const request: ReasonRequest = {
    title: 'Hủy đơn đã xác nhận',
    about: (
      <>
        <p className="font-semibold text-ink">
          {booking.guest?.name} · {booking.code}
        </p>
        <p>
          {booking.room?.name}, {formatDayMonth(booking.checkIn)}–{formatDayMonth(booking.checkOut)}
        </p>
        <p className="mt-1">{booking.guestId === null ? 'Khách này không có tài khoản nên bạn cần tự gọi báo cho khách.' : 'Khách mất phòng và sẽ thấy lý do này. Bạn nên gọi cho khách trước khi hủy.'}</p>
      </>
    ),
    confirm: 'Hủy đơn',
    reasons: ['Phòng gặp sự cố', 'Trùng lịch', 'Chủ nhà có việc đột xuất'],
    onConfirm: (reason) => cancel.mutate(reason),
  }
  return (
    <>
      <Button variant="secondary" disabled={cancel.isPending} onClick={() => setAsking(true)}>
        Hủy đơn
      </Button>
      {asking && <ReasonDialog request={request} onClose={() => setAsking(false)} />}
    </>
  )
}
