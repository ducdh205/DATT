import { useMutation } from '@tanstack/react-query'
import { apiFetch, errorMessage } from '../../lib/api'
import { formatDayMonth, formatVnd } from '../../lib/format'
import { Button } from '../ui'
import type { MyBooking } from './myBooking'

function waitingText({ cancelRequested, dateChangeRequest: change }: MyBooking): string | null {
  if (change) {
    const wanted = `${formatDayMonth(change.checkIn)} → ${formatDayMonth(change.checkOut)}, ${change.numGuests} khách, ${formatVnd(change.totalPrice)}`
    return `Xin đổi sang ${wanted}. Trong lúc chờ, đơn vẫn giữ ngày ở trên.`
  }
  if (cancelRequested) return 'Bạn đã xin hủy. Chủ nhà chưa trả lời thì đơn vẫn còn.'
  return null
}

function refusedText({ refusedRequest }: MyBooking): string | null {
  if (!refusedRequest) return null
  const asked = refusedRequest.type === 'date_change' ? 'đổi ngày' : 'hủy đơn'
  const reason = refusedRequest.reason ? `: ${refusedRequest.reason}` : ''
  return `Chủ nhà không đồng ý ${asked}${reason}. Đơn vẫn giữ như cũ.`
}

/** Yêu cầu hủy hoặc đổi ngày của khách: đang chờ (rút lại được), hoặc vừa bị chủ nhà từ chối. */
export default function RequestStatus({ booking, onWithdrawn }: { booking: MyBooking; onWithdrawn: () => void }) {
  const withdraw = useMutation({
    mutationFn: () => apiFetch(`/bookings/${booking.id}/withdraw`, { method: 'POST' }),
    onSuccess: onWithdrawn,
  })
  const waiting = waitingText(booking)
  const refused = refusedText(booking)
  if (waiting) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-ink">
        <p>{waiting}</p>
        <Button variant="secondary" disabled={withdraw.isPending} onClick={() => withdraw.mutate()}>
          Rút lại yêu cầu
        </Button>
        {withdraw.isError && <p role="alert" className="basis-full text-rose-700">{errorMessage(withdraw.error)}</p>}
      </div>
    )
  }
  return refused && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-ink">{refused}</p>
}
