import { CalendarCheck, Check, ShieldAlert, X } from 'lucide-react'
import { Button } from '../components/ui'
import { cx } from '../lib/cx'
import type { ChatMessage, ConfirmState } from './types'

const STATE_TEXT: Record<ConfirmState, string> = {
  pending: 'Đang chờ xác nhận',
  approved: 'Đã xác nhận',
  rejected: 'Đã từ chối',
  cancelled: 'Đã hủy',
}

export default function ConfirmCard({ confirm, disabled, onAnswer }: { confirm: NonNullable<ChatMessage['confirm']>; disabled?: boolean; onAnswer: (approved: boolean) => void }) {
  const pending = confirm.state === 'pending'
  const approved = confirm.state === 'approved'
  // "Đặt ngay" only when every action is a new booking; cancellations etc. keep the neutral "Xác nhận".
  const booking = confirm.actions.length > 0 && confirm.actions.every((a) => a.tool === 'create_booking')
  const Icon = booking ? CalendarCheck : ShieldAlert
  return (
    <div
      className={cx('mt-2 rounded-xl border p-3 text-sm', pending ? 'border-ocean-500/40 bg-mist-100 shadow-sm' : 'border-line bg-white', !pending && !approved && 'opacity-75')}
      role="group"
      aria-label="Xác nhận thao tác"
    >
      <p className="mb-1 flex items-center gap-1.5 font-semibold text-navy-900">
        <Icon aria-hidden className="size-4" strokeWidth={1.8} />
        {booking ? 'Xác nhận đặt phòng' : 'Cần bạn xác nhận'}
      </p>
      <ul className={cx('space-y-0.5 text-muted', confirm.actions.length > 1 && 'list-disc pl-5')}>
        {confirm.actions.map((a) => (
          <li key={a.toolCallId}>{a.summary}</li>
        ))}
      </ul>
      {pending ? (
        <div className="mt-2.5 flex gap-2">
          <Button disabled={disabled} onClick={() => onAnswer(true)}>
            <Check aria-hidden className="size-4" strokeWidth={1.8} />
            {booking ? 'Đặt ngay' : 'Xác nhận'}
          </Button>
          <Button variant="ghost" disabled={disabled} onClick={() => onAnswer(false)}>
            Để sau
          </Button>
        </div>
      ) : (
        <p className={cx('mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', approved ? 'bg-emerald-50 text-emerald-700' : 'bg-mist-100 text-muted')}>
          {approved ? <Check aria-hidden className="size-3" strokeWidth={2} /> : <X aria-hidden className="size-3" strokeWidth={2} />}
          {STATE_TEXT[confirm.state]}
        </p>
      )}
    </div>
  )
}
