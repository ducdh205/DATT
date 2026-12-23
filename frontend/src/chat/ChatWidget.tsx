import { FileText, Mountain, PanelRightClose, RotateCcw, SendHorizontal, Square, Wallet, Waves, X, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useLocation } from 'react-router-dom'
import DucAvatar from './DucAvatar'
import { useDuc } from './DucContext'
import { cx } from '../lib/cx'
import { SEARCH_PATH } from '../lib/routes'
import MessageBubble from './MessageBubble'
import { useChat } from './useChat'

const SUGGESTIONS: { icon: LucideIcon; label: string; text: string }[] = [
  { icon: Mountain, label: 'Đà Lạt cuối tuần', text: 'Tìm phòng 2 người ở Đà Lạt cuối tuần này' },
  { icon: Waves, label: 'Biển, có hồ bơi', text: 'Homestay nào gần biển có hồ bơi?' },
  { icon: Wallet, label: 'Dưới 1 triệu/đêm', text: 'Gợi ý homestay dưới 1 triệu một đêm' },
  { icon: FileText, label: 'Chính sách hủy', text: 'Chính sách hủy của homestay ở Đà Lạt thế nào?' },
]

const ROUND_BUTTON =
  'grid size-9 shrink-0 place-items-center rounded-full bg-navy-900 text-white transition hover:bg-navy-700 active:scale-95 disabled:bg-silver-200'

const SMALL_SCREEN = '(max-width: 639px)'

/** Khoảng hở phía trên câu trả lời khi cuộn tới nó. */
const ANSWER_GAP = 12

/** Cuộn xuống cuối, nhưng câu trả lời dài hơn khung (có thẻ phòng) thì dừng ở dòng đầu của nó để đọc từ đầu. */
function showNewest(list: HTMLElement, endsWithAnswer: boolean) {
  const bottom = list.scrollHeight - list.clientHeight
  const answer = list.lastElementChild
  if (!endsWithAnswer || !answer) {
    list.scrollTop = bottom
    return
  }
  const answerTop = answer.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop
  list.scrollTop = Math.min(bottom, answerTop - ANSWER_GAP)
}

/** Đức: the "Hỏi Đức" launcher and the right-side chat drawer. */
export default function ChatWidget() {
  const { messages, streaming, loading, canStop, stop, send, confirm, rate, retry, newThread } = useChat()
  const { open, setOpen, pending, takePending } = useDuc()
  const [draft, setDraft] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (listRef.current) showNewest(listRef.current, messages.at(-1)?.role === 'assistant')
  }, [messages, open])

  // A question from ask(): send it once the saved history has loaded (loading it replaces the messages);
  // if Đức is still answering, leave it in the message box rather than dropping it.
  useEffect(() => {
    if (!pending || loading) return
    const q = takePending()
    if (!q) return
    // Khách có thể đang gõ dở một tin: nối câu hỏi vào sau, không xóa mất tin đó.
    if (streaming) setDraft((typed) => (typed.trim() ? `${typed}\n${q}` : q))
    else send(q)
  }, [pending, loading, streaming, send, takePending])

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    // On a phone the drawer covers the page: stop the page behind from scrolling.
    const lock = window.matchMedia?.(SMALL_SCREEN).matches
    if (lock) document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      if (lock) document.body.style.overflow = ''
    }
  }, [open, setOpen])

  // On a phone the drawer hides the page: when the guest follows a link (a room card), get out of the way.
  const { pathname } = useLocation()
  const lastPath = useRef(pathname)
  useEffect(() => {
    if (pathname === lastPath.current) return
    lastPath.current = pathname
    if (window.matchMedia?.(SMALL_SCREEN).matches) setOpen(false)
  }, [pathname, setOpen])

  function submit(e?: FormEvent) {
    e?.preventDefault()
    if (!draft.trim() || streaming) return
    send(draft)
    setDraft('')
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }

  if (!open) {
    // The label shows where visitors start; elsewhere, and on phones, only the avatar, so it covers no prices or buttons.
    const small = pathname !== '/' && pathname !== SEARCH_PATH
    return (
      <button
        type="button"
        aria-label="Hỏi Đức"
        onClick={() => setOpen(true)}
        title="Hỏi Đức"
        className={cx(
          'fixed bottom-4 right-4 z-40 flex items-center gap-2.5 rounded-full bg-navy-900 p-1.5 text-left text-white shadow-[0_10px_26px_rgba(11,42,91,0.35)] transition-transform hover:-translate-y-0.5',
          !small && 'sm:bottom-5 sm:right-5 sm:pr-5',
        )}
      >
        <DucAvatar decorative animated size={40} />
        <span className={cx('hidden leading-tight', !small && 'sm:block')}>
          <span className="block text-sm font-semibold">Hỏi Đức</span>
          <span className="block text-[11px] text-mist-300">Tìm & đặt phòng giúp bạn</span>
        </span>
      </button>
    )
  }

  const last = messages.length - 1
  return (
    <section
      role="dialog"
      aria-label="Trợ lý Đức"
      className="fixed inset-y-0 right-0 z-50 flex h-dvh w-full animate-[duc-drawer_.25s_ease-out] flex-col bg-canvas shadow-[-20px_0_50px_rgba(11,42,91,0.2)] sm:w-[420px]"
    >
      <header className="flex items-center gap-3 bg-gradient-to-br from-navy-900 to-navy-700 px-4 py-4 text-white">
        <DucAvatar decorative size={44} />
        <div className="flex-1">
          <p className="flex items-center gap-2 font-display text-lg font-bold">
            Đức <span aria-label="Đang trực tuyến" className="inline-block size-2 rounded-full bg-emerald-400" />
          </p>
          <p className="text-xs text-mist-300">Hướng dẫn viên du lịch của bạn</p>
        </div>
        <button type="button" aria-label="Cuộc trò chuyện mới" title="Cuộc trò chuyện mới" onClick={newThread} disabled={streaming} className="rounded-lg p-2 hover:bg-white/10 disabled:opacity-50">
          <RotateCcw aria-hidden className="size-4" strokeWidth={1.8} />
        </button>
        <button type="button" aria-label="Đóng trợ lý" title="Đóng" onClick={() => setOpen(false)} className="rounded-lg p-2 hover:bg-white/10">
          <PanelRightClose aria-hidden className="hidden size-5 sm:block" strokeWidth={1.8} />
          <X aria-hidden className="size-5 sm:hidden" strokeWidth={1.8} />
        </button>
      </header>

      <div ref={listRef} className="flex-1 space-y-4 overflow-y-auto bg-gradient-to-b from-mist-100/70 to-canvas px-4 py-5" aria-live="polite">
        {messages.length === 0 && (
          <div className="space-y-3">
            <div className="chat-msg-in flex items-start gap-2.5">
              <DucAvatar decorative animated size={30} />
              <p className="chat-bubble rounded-[20px] rounded-tl-md bg-white px-3.5 py-2.5 text-sm leading-relaxed">
                Chào bạn, mình là <b>Đức</b>! Mình tìm phòng, so sánh giá, giải thích chính sách và đặt phòng giúp bạn. Bạn muốn đi đâu nè?
              </p>
            </div>
            <div role="group" aria-label="Gợi ý" className="chat-msg-in flex flex-wrap gap-2 pl-10" style={{ animationDelay: '120ms' }}>
              {SUGGESTIONS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => send(s.text)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-silver-200 bg-white px-3 py-1.5 text-xs font-medium text-navy-900 transition hover:-translate-y-px hover:border-ocean-500 hover:bg-mist-100"
                >
                  <s.icon aria-hidden className="size-3.5" strokeWidth={1.8} />
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <MessageBubble
            key={m.id}
            msg={m}
            prev={messages[i - 1]}
            live={streaming && i === last}
            busy={streaming}
            onConfirm={confirm}
            onRate={(rating) => m.logId != null && rate(m.id, m.logId, rating)}
            onRetry={i === last ? retry : undefined}
          />
        ))}
      </div>

      <form onSubmit={submit} className="bg-canvas px-4 pb-4 pt-2">
        <div className="flex items-end gap-2 rounded-[22px] border border-silver-200 bg-white py-1.5 pl-4 pr-1.5 shadow-[0_4px_16px_rgba(11,42,91,0.06)] transition focus-within:border-ocean-500 focus-within:ring-4 focus-within:ring-ocean-500/10">
          <textarea
            ref={inputRef}
            aria-label="Tin nhắn"
            rows={1}
            maxLength={2000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKey}
            placeholder="Nhắn cho Đức…"
            className="field-sizing-content max-h-32 flex-1 resize-none bg-transparent py-1.5 text-sm leading-relaxed text-ink placeholder:text-faint focus:outline-none"
          />
          {canStop ? (
            <button type="button" aria-label="Dừng" title="Dừng" onClick={stop} className={ROUND_BUTTON}>
              <Square aria-hidden className="size-3.5 fill-current" />
            </button>
          ) : (
            <button type="submit" aria-label="Gửi" disabled={streaming || !draft.trim()} className={ROUND_BUTTON}>
              <SendHorizontal aria-hidden className="size-4" strokeWidth={1.8} />
            </button>
          )}
        </div>
        <p className="mt-2 text-center text-[11px] text-faint">Đức có thể nhầm, hãy kiểm tra lại trước khi đặt.</p>
      </form>
    </section>
  )
}
