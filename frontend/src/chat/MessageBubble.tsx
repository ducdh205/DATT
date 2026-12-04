import Markdown from 'react-markdown'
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
}

export default function MessageBubble({ msg, prev, live, busy, onConfirm, onRate }: Props) {
  if (msg.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-navy-900 px-3 py-2 text-sm text-white">{msg.text}</div>
      </div>
    )
  }
  const empty = !msg.text && !msg.rooms?.length && !msg.confirm && !msg.error
  return (
    <div className="flex items-start gap-2" data-testid="assistant-message">
      <DucAvatar decorative size={28} mood={ducMood(msg, live, prev)} />
      <div className="min-w-0 max-w-[88%] flex-1">
        {(msg.text || msg.status || (live && empty) || msg.error) && (
          <div className="rounded-2xl rounded-tl-sm border border-line bg-white px-3 py-2 text-sm text-ink">
            {msg.text && (
              <div className="space-y-2 [&_a]:text-ocean-500 [&_a]:underline [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5">
                <Markdown>{msg.text}</Markdown>
              </div>
            )}
            {(msg.status || (live && empty)) && (
              <p className="flex items-center gap-2 text-xs text-muted" role="status">
                <span aria-hidden className="flex gap-1">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="size-1.5 animate-pulse rounded-full bg-mist-300" style={{ animationDelay: `${i * 0.2}s` }} />
                  ))}
                </span>
                {msg.status ?? 'Đức đang tìm phòng trống…'}
              </p>
            )}
            {msg.error && (
              <p className="text-xs text-rose-700" role="alert">
                {msg.error}
              </p>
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
        {msg.sources && msg.sources.length > 0 && <SourceList sources={msg.sources} />}
        {msg.logId != null && !live && <FeedbackButtons value={msg.feedback} onRate={onRate} />}
      </div>
    </div>
  )
}
