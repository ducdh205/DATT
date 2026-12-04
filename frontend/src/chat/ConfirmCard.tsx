import { CalendarCheck, Check, ShieldAlert } from 'lucide-react'
import { Button } from '../components/ui'
import type { ChatMessage, ConfirmState } from './types'

const STATE_TEXT: Record<ConfirmState, string> = {
  pending: 'Đang chờ xác nhận',
  approved: 'Đã xác nhận',
  rejected: 'Đã từ chối',
  cancelled: 'Đã hủy',
}

export default function ConfirmCard({ confirm, disabled, onAnswer }: { confirm: NonNullable<ChatMessage['confirm']>; disabled?: boolean; onAnswer: (approved: boolean) => void }) {
  const pending = confirm.state === 'pending'
  // "Đặt ngay" only when every action is a new booking; cancellations etc. keep the neutral "Xác nhận".
  const booking = confirm.actions.length > 0 && confirm.actions.every((a) => a.tool === 'create_booking')
  const Icon = booking ? CalendarCheck : ShieldAlert
  return (
    <div className="mt-2 rounded-xl border border-mist-300 bg-mist-100 p-3 text-sm" role="group" aria-label="Xác nhận thao tác">
      <p className="mb-1 flex items-center gap-1.5 font-semibold text-navy-900">
        <Icon aria-hidden className="size-4" strokeWidth={1.8} />
        {booking ? 'Xác nhận đặt phòng' : 'Cần bạn xác nhận'}
      </p>
      <ul className="list-disc space-y-0.5 pl-5 text-muted">
        {confirm.actions.map((a) => (
          <li key={a.toolCallId}>{a.summary}</li>
        ))}
      </ul>
      {pending ? (
        <div className="mt-2 flex gap-2">
          <Button disabled={disabled} onClick={() => onAnswer(true)}>
            <Check aria-hidden className="size-4" strokeWidth={1.8} />
            {booking ? 'Đặt ngay' : 'Xác nhận'}
          </Button>
          <Button variant="ghost" disabled={disabled} onClick={() => onAnswer(false)}>
            Để sau
          </Button>
        </div>
      ) : (
        <p className="mt-2 text-xs font-medium text-muted">{STATE_TEXT[confirm.state]}</p>
      )}
    </div>
  )
}
