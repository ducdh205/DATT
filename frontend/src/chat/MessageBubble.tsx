import { RotateCcw } from 'lucide-react'
import { cx } from '../lib/cx'
import ChatMarkdown from './ChatMarkdown'
import ConfirmCard from './ConfirmCard'
import DucAvatar from './DucAvatar'
import FeedbackButtons from './FeedbackButtons'
import { ducMood } from './mood'
import RoomCard from './RoomCard'
import SourceList from './SourceList'
import type { ChatMessage } from './types'

type Props = {
  msg: ChatMessage
  prev?: ChatMessage // the message before, for Đức's mood
  live: boolean // this is the reply currently streaming
  busy: boolean // some run is streaming (confirm buttons wait)
  onConfirm: (approved: boolean) => void
  onRate: (rating: 1 | -1) => void
  onRetry?: () => void // only for the last message
}

export default function MessageBubble({ msg, prev, live, busy, onConfirm, onRate, onRetry }: Props) {
  if (msg.role === 'user') {
    return (
      <div className="chat-msg-in flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-[20px] rounded-br-md bg-gradient-to-br from-navy-700 to-navy-900 px-3.5 py-2.5 text-sm leading-relaxed text-white shadow-[0_4px_14px_rgba(11,42,91,0.18)]">
          {msg.text}
        </div>
      </div>
    )
  }
  const text = msg.text.trim()
  const empty = !text && !msg.rooms?.length && !msg.confirm && !msg.error
  // A failed reply to a question can be asked again; a failed confirm is answered by asking anew.
  const canRetry = Boolean(msg.error && !live && !busy && prev?.role === 'user' && onRetry)
  // "Mình chưa có thông tin…" cites nothing: a list of unrelated sources under it would only confuse.
  const showSources = Boolean(msg.sources?.length) && (live || /\[\d{1,2}\]/.test(text))
  return (
    <div className="chat-msg-in flex items-start gap-2.5" data-testid="assistant-message">
      <DucAvatar decorative size={30} mood={ducMood(msg, live, prev)} />
      <div className="min-w-0 max-w-[90%] flex-1">
        {(text || msg.status || (live && empty) || msg.error) && (
          <div className="chat-bubble w-fit max-w-full rounded-[20px] rounded-tl-md bg-white px-3.5 py-2.5 text-sm text-ink">
            {text && <ChatMarkdown sources={msg.sources?.length}>{text}</ChatMarkdown>}
            {(msg.status || (live && empty)) && (
              <p className={cx('flex items-center gap-2 text-xs text-muted', text && 'mt-2')} role="status">
                <span aria-hidden className="flex gap-1">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="chat-typing-dot size-1.5 rounded-full bg-ocean-500/60" style={{ animationDelay: `${i * 0.15}s` }} />
                  ))}
                </span>
                {msg.status ?? 'Đức đang soạn trả lời…'}
              </p>
            )}
            {msg.error && (
              <div className={cx('flex flex-wrap items-center gap-x-3 gap-y-1 text-xs', text && 'mt-2')}>
                <p className="text-rose-700" role="alert">
                  {msg.error}
                </p>
                {canRetry && (
                  <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 rounded-full border border-silver-200 px-2.5 py-1 font-medium text-navy-900 hover:border-ocean-500 hover:bg-mist-100">
                    <RotateCcw aria-hidden className="size-3" strokeWidth={2} />
                    Thử lại
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        {msg.rooms && msg.rooms.length > 0 && (
          <div className="mt-2 grid grid-cols-2 gap-2">
            {msg.rooms.slice(0, 6).map((r) => (
              <RoomCard key={r.id} room={r} />
            ))}
          </div>
        )}
        {msg.confirm && <ConfirmCard confirm={msg.confirm} disabled={busy} onAnswer={onConfirm} />}
        {showSources && <SourceList sources={msg.sources ?? []} />}
        {msg.logId != null && !live && !(msg.error && !text) && <FeedbackButtons value={msg.feedback} onRate={onRate} />}
      </div>
    </div>
  )
}
