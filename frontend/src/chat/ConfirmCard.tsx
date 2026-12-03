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
  return (
    <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm" role="group" aria-label="Xác nhận thao tác">
      <p className="mb-1 font-medium text-amber-900">Cần bạn xác nhận:</p>
      <ul className="list-disc space-y-0.5 pl-5 text-slate-800">
        {confirm.actions.map((a) => (
          <li key={a.toolCallId}>{a.summary}</li>
        ))}
      </ul>
      {pending ? (
        <div className="mt-2 flex gap-2">
          <Button disabled={disabled} onClick={() => onAnswer(true)}>
            Xác nhận
          </Button>
          <Button variant="secondary" disabled={disabled} onClick={() => onAnswer(false)}>
            Từ chối
          </Button>
        </div>
      ) : (
        <p className="mt-2 text-xs font-medium text-slate-600">{STATE_TEXT[confirm.state]}</p>
      )}
    </div>
  )
}
