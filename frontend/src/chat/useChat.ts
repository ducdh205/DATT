import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { getToken } from '../lib/api'
import { readStorage, writeStorage } from '../lib/storage'
import { claimThread, fetchThread, resumeChat, sendFeedback, streamChat } from './chatApi'
import { chatReducer, initialChatState, type ChatAction } from './chatReducer'
import type { SSEEvent } from './sse'

const ANONYMOUS_KEY = 'chat:anon'
const threadStorageKey = (userId?: number | null) => (userId == null ? ANONYMOUS_KEY : `chat:${userId}`)

/** Id cuộc trò chuyện do trình duyệt tạo: lưu được ngay khi gửi, nên tải lại trang giữa chừng không mất câu hỏi. */
function newThreadId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16)) // randomUUID chỉ có trên https
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** Khách chat rồi mới đăng nhập: giữ cuộc trò chuyện đó, để nói tiếp được ngay. */
async function keepAnonymousThread(userKey: string): Promise<void> {
  const anonymousThread = readStorage(ANONYMOUS_KEY)
  if (!anonymousThread) return
  if (await claimThread(anonymousThread)) writeStorage(userKey, anonymousThread)
  writeStorage(ANONYMOUS_KEY, null) // người dùng máy này sau đó không đọc được chuyện của khách vừa rồi
}

/** SSE event → reducer action (unknown events are ignored). */
function eventToAction(e: SSEEvent): ChatAction | null {
  const d = e.data ?? {}
  switch (e.event) {
    case 'token':
    case 'replace':
      return { type: e.event, text: String(d.text ?? '') }
    case 'tool_start':
      return { type: 'tool_start', tool: d.tool, label: d.label }
    case 'tool_end':
      return { type: 'tool_end', tool: d.tool, ok: !!d.ok }
    case 'rooms':
      return Array.isArray(d.items) ? { type: 'rooms', items: d.items, stay: d.stay ?? undefined } : null
    case 'sources':
      return Array.isArray(d.items) ? { type: 'sources', items: d.items } : null
    case 'booking':
      return d.code ? { type: 'booking', booking: d } : null
    case 'confirm_required':
      return { type: 'confirm_required', actions: d.actions ?? [] }
    case 'done':
      return { type: 'done', threadId: d.threadId, logId: d.logId }
    case 'error':
      return { type: 'error', message: d.message ?? 'Trợ lý gặp lỗi, bạn thử lại sau nhé.' }
    default:
      return null
  }
}

/**
 * Conversation state for the widget. The thread id is kept per user (`chat:<userId|anon>`), so logging in as
 * someone else switches to that person's thread — never shows the previous person's messages. Only a chat started
 * in this tab before logging in moves along to the account.
 */
export function useChat() {
  const { user, ready } = useAuth()
  const queryClient = useQueryClient()
  const key = threadStorageKey(user?.id)
  const [state, dispatch] = useReducer(chatReducer, initialChatState)
  const gen = useRef(0) // bumps on user switch; events of an older generation are dropped
  const abort = useRef<AbortController | null>(null)
  const { threadId } = state
  const [loading, setLoading] = useState(false) // saved thread history in flight
  const wasAnonymous = useRef(false) // trang này đã mở lúc chưa đăng nhập
  const [answering, setAnswering] = useState(false) // đang trả lời một câu hỏi (không phải đang đặt, hủy...)

  useEffect(() => {
    if (!ready) return
    const g = ++gen.current
    abort.current?.abort()
    dispatch({ type: 'reset' })
    const isAnonymous = key === ANONYMOUS_KEY
    const justLoggedIn = !isAnonymous && wasAnonymous.current
    wasAnonymous.current = isAnonymous && !getToken() // còn token là máy chủ đang lỗi, không phải khách chưa đăng nhập
    const ctrl = new AbortController()

    async function loadSavedThread() {
      if (justLoggedIn) await keepAnonymousThread(key)
      const savedThreadId = readStorage(key)
      if (!savedThreadId || g !== gen.current) return
      const history = await fetchThread(savedThreadId, ctrl.signal)
      if (g === gen.current) dispatch({ type: 'loaded', threadId: savedThreadId, ...history })
    }

    setLoading(Boolean(readStorage(key) || (justLoggedIn && readStorage(ANONYMOUS_KEY))))
    loadSavedThread()
      .catch(() => {
        /* unreadable thread: start fresh on the next message */
      })
      .finally(() => {
        if (g === gen.current) setLoading(false)
      })
    return () => ctrl.abort()
  }, [key, ready])

  const run = useCallback(
    (start: (onEvent: (e: SSEEvent) => void, signal: AbortSignal) => Promise<void>) => {
      const g = gen.current
      abort.current?.abort()
      const ctrl = new AbortController()
      abort.current = ctrl
      return start((e) => {
        if (g !== gen.current) return
        const a = eventToAction(e)
        if (!a) return
        if (a.type === 'done' && a.threadId) writeStorage(key, a.threadId)
        dispatch(a)
      }, ctrl.signal)
    },
    [key],
  )

  const send = useCallback(
    (text: string) => {
      const message = text.trim()
      if (!message) return
      const id = threadId ?? newThreadId()
      writeStorage(key, id)
      dispatch({ type: 'user_sent', text: message, threadId: id })
      setAnswering(true)
      return run((onEvent, signal) => streamChat({ threadId: id, message }, onEvent, signal))
    },
    [key, run, threadId],
  )

  const confirm = useCallback(
    (approved: boolean) => {
      if (!threadId) return
      dispatch({ type: 'confirm_clicked', approved })
      setAnswering(false)
      const finished = run((onEvent, signal) => resumeChat({ threadId, approved }, onEvent, signal))
      // Đức vừa đặt, sửa hoặc hủy: trang đang mở (Đơn của tôi, lịch phòng...) phải tải lại dữ liệu.
      return approved ? finished.then(() => queryClient.invalidateQueries()) : finished
    },
    [queryClient, run, threadId],
  )

  /** Dừng câu đang trả lời. Không dừng lúc đang đặt hay hủy, vì việc đó có thể đã làm xong ở máy chủ. */
  const stop = useCallback(() => {
    abort.current?.abort()
    dispatch({ type: 'stopped' })
  }, [])

  /** Sends the last question again after its reply failed. */
  const lastQuestion = [...state.messages].reverse().find((m) => m.role === 'user')?.text
  const retry = useCallback(() => {
    if (!lastQuestion) return
    dispatch({ type: 'drop_last_turn' })
    send(lastQuestion)
  }, [lastQuestion, send])

  const rate = useCallback(async (id: string, logId: number, rating: 1 | -1) => {
    dispatch({ type: 'feedback', id, rating })
    await sendFeedback(logId, rating)
  }, [])

  const newThread = useCallback(() => {
    gen.current++
    abort.current?.abort()
    writeStorage(key, null)
    setLoading(false)
    dispatch({ type: 'reset' })
  }, [key])

  return { ...state, loading: loading || !ready, canStop: state.streaming && answering, stop, send, confirm, rate, retry, newThread }
}
