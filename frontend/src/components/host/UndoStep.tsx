import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiFetch, errorMessage } from '../../lib/api'
import { STATUS_LABELS } from '../../lib/format'
import { queryKeys } from '../../lib/queryKeys'
import type { Booking } from '../../lib/types'
import type { ActionResult } from './StayActions'

const UNDO_MS = 24 * 3_600_000
const NO_SHOW_REASON = 'Khách không đến'

type Step = { name: string; doneAt?: string | null }

function lastStepOf(booking: Booking): Step | null {
  if (booking.status === 'checked_in') return { name: 'nhận phòng', doneAt: booking.checkedInAt }
  if (booking.status === 'completed') return { name: 'trả phòng', doneAt: booking.checkedOutAt }
  if (booking.status === 'cancelled' && booking.statusReason === NO_SHOW_REASON) return { name: 'không đến', doneAt: booking.updatedAt }
  return null
}

/** Tên bước chủ nhà vừa bấm mà API còn cho hoàn tác (trong 24 giờ), nếu không thì null. */
function undoableStep(booking: Booking): string | null {
  const step = lastStepOf(booking)
  if (!step?.doneAt) return null
  return Date.now() - Date.parse(step.doneAt) < UNDO_MS ? step.name : null
}

/** Nút "Hoàn tác" cho lần bấm nhầm nhận phòng, trả phòng hoặc không đến. */
export default function UndoStep({ booking, onResult }: { booking: Booking; onResult: (result: ActionResult) => void }) {
  const queryClient = useQueryClient()
  const undo = useMutation({
    mutationFn: () => apiFetch<Booking>(`/bookings/${booking.id}/undo`, { method: 'POST' }),
    onSuccess: ({ data }) => {
      onResult({ done: `Đã hoàn tác. Đơn ${booking.code} trở lại “${STATUS_LABELS[data.status]}”.` })
      return queryClient.invalidateQueries({ queryKey: queryKeys.allHost })
    },
    onError: (error) => onResult({ error: errorMessage(error) }),
  })
  const step = undoableStep(booking)
  if (!step) return null
  return (
    <button type="button" disabled={undo.isPending} onClick={() => undo.mutate()} className="text-sm font-semibold underline disabled:opacity-50">
      Hoàn tác {step}
    </button>
  )
}
