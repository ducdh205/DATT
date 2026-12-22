import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ApiError, apiFetch, errorMessage } from '../../lib/api'
import { Alert, Button, Input } from '../ui'
import { isLateCancel, type MyBooking } from './myBooking'

/** Asks before cancelling and says what will happen: cancelled at once, or a request the host must approve. */
export default function CancelForm({ booking, onDone, onClose }: { booking: MyBooking; onDone: (awaitingHost: boolean) => void; onClose: () => void }) {
  const late = isLateCancel(booking)
  const [reason, setReason] = useState('')
  const cancel = useMutation({
    mutationFn: () => apiFetch<{ status: string }>(`/bookings/${booking.id}/cancel`, { method: 'POST', json: reason.trim() ? { reason } : {} }),
    onSuccess: (res) => onDone(res.data.status === 'pending_approval'),
    onError: (e) => {
      if (e instanceof ApiError && e.code === 'APPROVAL_PENDING') onDone(true)
    },
  })
  function submit(e: FormEvent) {
    e.preventDefault()
    cancel.mutate()
  }
  const sendLabel = late ? 'Gửi yêu cầu' : 'Xác nhận hủy'

  return (
    <form onSubmit={submit} aria-label="Hủy đơn" className="space-y-3 border-t border-line bg-rose-50/50 p-4">
      <p className="font-semibold text-navy-900">{late ? 'Gửi yêu cầu hủy cho chủ nhà?' : 'Hủy đơn này miễn phí?'}</p>
      {late && (
        <>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            <li>Đã quá hạn hủy miễn phí nên cần chủ nhà đồng ý.</li>
            <li>Chủ nhà từ chối hoặc chưa trả lời thì đơn vẫn còn, bạn vẫn nhận phòng như thường.</li>
            <li>Bạn rút lại yêu cầu được bất cứ lúc nào khi chủ nhà chưa trả lời.</li>
          </ul>
          <Input aria-label="Lý do hủy" placeholder="Lý do (không bắt buộc)" maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </>
      )}
      <p className="text-sm text-muted">HST chưa thu tiền của đơn này nên không trừ khoản nào.</p>
      {cancel.isError && <Alert>{errorMessage(cancel.error)}</Alert>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          Giữ đơn
        </Button>
        <Button type="submit" variant="danger" disabled={cancel.isPending}>
          {cancel.isPending ? 'Đang gửi...' : sendLabel}
        </Button>
      </div>
    </form>
  )
}
