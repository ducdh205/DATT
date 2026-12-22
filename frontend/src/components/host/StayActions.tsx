import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiFetch, errorMessage } from '../../lib/api'
import { queryKeys } from '../../lib/queryKeys'
import type { Booking } from '../../lib/types'
import { Button } from '../ui'

type Action = 'check-in' | 'check-out' | 'no-show'

/** What a list does after an action: `done` or `error`. `booking`: the step just taken can be undone. */
export type ActionResult = { done?: string; error?: string; booking?: Booking }

/** Which stay buttons the backend accepts for this booking today (same rules as the API). */
function stayActionsFor(b: Pick<Booking, 'status' | 'checkIn' | 'checkOut'>, today: string): Action[] {
  if (b.status === 'checked_in') return ['check-out']
  if (b.status !== 'confirmed' || today < b.checkIn) return []
  return today < b.checkOut ? ['check-in', 'no-show'] : ['check-out', 'no-show']
}

const LABELS: Record<Action, string> = { 'check-in': 'Nhận phòng', 'check-out': 'Trả phòng', 'no-show': 'Không đến' }

/** Each one asks first; a slip can still be undone for a day (UndoStep). */
const ASK: Record<Action, (guest: string) => string> = {
  'check-in': (g) => `${g} đã nhận phòng?`,
  'check-out': (g) => `${g} đã trả phòng?`,
  'no-show': (g) => `${g} không đến? Đơn sẽ bị hủy.`,
}

const DONE: Record<Action, (guest: string) => string> = {
  'check-in': (g) => `${g} đã nhận phòng.`,
  'check-out': (g) => `${g} đã trả phòng.`,
  'no-show': (g) => `Đã hủy đơn của ${g} vì khách không đến.`,
}

/** "Nhận phòng" / "Trả phòng" / "Không đến" for one booking; refreshes every host query afterwards. */
export default function StayActions({ booking, today, onResult }: { booking: Booking; today: string; onResult?: (r: ActionResult) => void }) {
  const qc = useQueryClient()
  const guest = booking.guest?.name ?? `Khách đơn ${booking.code}`
  const act = useMutation({
    mutationFn: (a: Action) => apiFetch<Booking>(`/bookings/${booking.id}/${a}`, { method: 'POST' }),
    onSuccess: ({ data }, a) => {
      onResult?.({ done: DONE[a](guest), booking: data })
      qc.invalidateQueries({ queryKey: queryKeys.allApprovals }) // server đóng luôn yêu cầu khách đang chờ
      return qc.invalidateQueries({ queryKey: queryKeys.allHost })
    },
    onError: (e) => onResult?.({ error: errorMessage(e) }),
  })
  const actions = stayActionsFor(booking, today)
  const question = (a: Action) =>
    `${booking.cancelRequested ? 'Khách đang xin hủy đơn này. ' : ''}${ASK[a](guest)}\n\nBấm nhầm thì hoàn tác được trong 24 giờ.`
  if (actions.length === 0) return null

  return (
    <div className="flex flex-wrap gap-2">
      {actions.map((a) => (
        <Button
          key={a}
          variant={a === 'no-show' ? 'secondary' : 'primary'}
          disabled={act.isPending}
          onClick={() => window.confirm(question(a)) && act.mutate(a)}
        >
          {LABELS[a]}
        </Button>
      ))}
    </div>
  )
}
