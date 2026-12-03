import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import MessageBubble from './MessageBubble'
import { useChat } from './useChat'

const SUGGESTIONS = ['Chính sách hủy của homestay ở Đà Lạt thế nào?', 'Tìm phòng 2 người ở Sa Pa cuối tuần này', 'Homestay nào ở Hội An có hồ bơi?']

export default function ChatWidget() {
  const chat = useChat()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [chat.messages, open])

  function submit(e?: FormEvent) {
    e?.preventDefault()
    if (!draft.trim() || chat.streaming) return
    chat.send(draft)
    setDraft('')
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-teal-700 px-4 py-3 text-sm font-medium text-white shadow-lg hover:bg-teal-800"
      >
        <span aria-hidden>💬</span> Hỏi trợ lý
      </button>
    )
  }

  const lastId = chat.messages[chat.messages.length - 1]?.id
  return (
    <section
      aria-label="Trợ lý ảo"
      className="fixed bottom-5 right-5 z-40 flex h-[min(640px,calc(100vh-2.5rem))] w-[min(400px,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
    >
      <header className="flex items-center gap-2 border-b border-slate-200 bg-teal-700 px-4 py-3 text-white">
        <div className="flex-1">
          <p className="text-sm font-semibold">Trợ lý HomestayViệt</p>
          <p className="text-[11px] text-teal-100">Hỏi về homestay, tìm và đặt phòng</p>
        </div>
        <button type="button" onClick={chat.newThread} className="rounded px-2 py-1 text-xs hover:bg-teal-800" disabled={chat.streaming}>
          Cuộc trò chuyện mới
        </button>
        <button type="button" aria-label="Đóng trợ lý" onClick={() => setOpen(false)} className="rounded px-2 py-1 hover:bg-teal-800">
          ✕
        </button>
      </header>

      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-3 py-4" aria-live="polite">
        {chat.messages.length === 0 && (
          <div className="space-y-2 text-sm text-slate-600">
            <p>Xin chào! Mình có thể giúp bạn tìm hiểu homestay, tìm phòng trống và đặt phòng.</p>
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" onClick={() => chat.send(s)} className="block w-full rounded-lg border border-slate-200 px-3 py-2 text-left hover:bg-slate-50">
                {s}
              </button>
            ))}
          </div>
        )}
        {chat.messages.map((m) => (
          <MessageBubble
            key={m.id}
            msg={m}
            live={chat.streaming && m.id === lastId}
            busy={chat.streaming}
            onConfirm={chat.confirm}
            onRate={(rating) => m.logId != null && chat.rate(m.id, m.logId, rating)}
          />
        ))}
      </div>

      <form onSubmit={submit} className="flex items-end gap-2 border-t border-slate-200 p-3">
        <textarea
          aria-label="Tin nhắn"
          rows={1}
          maxLength={2000}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
          placeholder="Nhập câu hỏi..."
          className="max-h-32 flex-1 resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
        />
        <button
          type="submit"
          disabled={chat.streaming || !draft.trim()}
          className="rounded-lg bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
        >
          Gửi
        </button>
      </form>
    </section>
  )
}
