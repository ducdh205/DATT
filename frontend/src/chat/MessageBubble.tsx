import Markdown from 'react-markdown'
import ConfirmCard from './ConfirmCard'
import FeedbackButtons from './FeedbackButtons'
import RoomCard from './RoomCard'
import SourceList from './SourceList'
import type { ChatMessage } from './types'

type Props = {
  msg: ChatMessage
  live: boolean // this is the reply currently streaming
  busy: boolean // some run is streaming (confirm buttons wait)
  onConfirm: (approved: boolean) => void
  onRate: (rating: 1 | -1) => void
}

export default function MessageBubble({ msg, live, busy, onConfirm, onRate }: Props) {
  if (msg.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-teal-700 px-3 py-2 text-sm text-white">{msg.text}</div>
      </div>
    )
  }
  const empty = !msg.text && !msg.rooms?.length && !msg.confirm && !msg.error
  return (
    <div className="flex justify-start" data-testid="assistant-message">
      <div className="max-w-[92%] rounded-2xl rounded-bl-sm bg-slate-100 px-3 py-2 text-sm text-slate-800">
        {msg.text && (
          <div className="prose-chat space-y-2 [&_a]:text-teal-700 [&_a]:underline [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5">
            <Markdown>{msg.text}</Markdown>
          </div>
        )}
        {(msg.status || (live && empty)) && (
          <p className="flex items-center gap-2 text-xs italic text-slate-500" role="status">
            <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-teal-500" />
            {msg.status ?? 'Đang trả lời...'}
          </p>
        )}
        {msg.rooms && msg.rooms.length > 0 && (
          <div className="mt-2 grid gap-2">
            {msg.rooms.slice(0, 5).map((r) => (
              <RoomCard key={r.id} room={r} />
            ))}
          </div>
        )}
        {msg.confirm && <ConfirmCard confirm={msg.confirm} disabled={busy} onAnswer={onConfirm} />}
        {msg.sources && msg.sources.length > 0 && <SourceList sources={msg.sources} />}
        {msg.error && (
          <p className="mt-1 text-xs text-rose-700" role="alert">
            {msg.error}
          </p>
        )}
        {msg.logId != null && !live && <FeedbackButtons value={msg.feedback} onRate={onRate} />}
      </div>
    </div>
  )
}
