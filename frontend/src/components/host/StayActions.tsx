import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiFetch, errorMessage } from '../../lib/api'
import type { Booking } from '../../lib/types'
import { Button } from '../ui'

type Action = 'check-in' | 'check-out' | 'no-show'

/** Which stay buttons the backend accepts for this booking today (same rules as the API). */
function stayActionsFor(b: Pick<Booking, 'status' | 'checkIn' | 'checkOut'>, today: string): Action[] {
  if (b.status === 'checked_in') return ['check-out']
  if (b.status !== 'confirmed' || today < b.checkIn) return []
  return today < b.checkOut ? ['check-in', 'no-show'] : ['check-out', 'no-show']
}

const LABELS: Record<Action, string> = { 'check-in': 'Đã nhận phòng', 'check-out': 'Đã trả phòng', 'no-show': 'Khách không đến' }

/** None of these can be undone, so each one asks first. */
const ASK: Record<Action, (guest: string) => string> = {
  'check-in': (g) => `${g} đã nhận phòng?`,
  'check-out': (g) => `${g} đã trả phòng?`,
  'no-show': (g) => `${g} không đến? Đơn sẽ bị hủy.`,
}

/** "Đã nhận phòng" / "Đã trả phòng" / "Khách không đến" for one booking; refreshes every host query afterwards. */
export default function StayActions({ booking, today, onError }: { booking: Booking; today: string; onError?: (msg: string) => void }) {
  const qc = useQueryClient()
  const act = useMutation({
    mutationFn: (a: Action) => apiFetch<Booking>(`/bookings/${booking.id}/${a}`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['host'] }),
    onError: (e) => onError?.(errorMessage(e)),
  })
  const actions = stayActionsFor(booking, today)
  if (actions.length === 0) return null

  function run(a: Action) {
    if (!window.confirm(ASK[a](booking.guest?.name ?? `Khách đơn ${booking.code}`))) return
    act.mutate(a)
  }

  return (
    <div className="flex flex-wrap gap-2">
      {actions.map((a) => (
        <Button key={a} variant={a === 'no-show' ? 'secondary' : 'primary'} disabled={act.isPending} onClick={() => run(a)}>
          {LABELS[a]}
        </Button>
      ))}
    </div>
  )
}
