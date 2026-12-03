import { useCallback, useEffect, useReducer, useRef } from 'react'
import { useAuth } from '../auth/AuthContext'
import { fetchThread, resumeChat, sendFeedback, streamChat } from './chatApi'
import { chatReducer, initialChatState, type ChatAction } from './chatReducer'
import type { SSEEvent } from './sse'

export const threadStorageKey = (userId?: number | null) => `chat:${userId ?? 'anon'}`

function readThread(key: string): string | undefined {
  try {
    return localStorage.getItem(key) ?? undefined
  } catch {
    return undefined
  }
}

function writeThread(key: string, threadId: string | null) {
  try {
    if (threadId) localStorage.setItem(key, threadId)
    else localStorage.removeItem(key)
  } catch {
    /* storage unavailable: the thread just won't survive a reload */
  }
}

/** SSE event → reducer action (unknown events are ignored). */
export function eventToAction(e: SSEEvent): ChatAction | null {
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
    case 'sources':
      return Array.isArray(d.items) ? { type: e.event, items: d.items } : null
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
 * someone else switches to that person's thread — never shows the previous person's messages.
 */
export function useChat() {
  const { user, ready } = useAuth()
  const key = threadStorageKey(user?.id)
  const [state, dispatch] = useReducer(chatReducer, initialChatState)
  const gen = useRef(0) // bumps on user switch; events of an older generation are dropped
  const abort = useRef<AbortController | null>(null)
  const threadRef = useRef<string | undefined>(undefined)
  threadRef.current = state.threadId

  useEffect(() => {
    if (!ready) return
    const g = ++gen.current
    abort.current?.abort()
    dispatch({ type: 'reset' })
    const threadId = readThread(key)
    if (!threadId) return
    const ctrl = new AbortController()
    fetchThread(threadId, ctrl.signal)
      .then((h) => {
        if (g === gen.current) dispatch({ type: 'loaded', threadId, ...h })
      })
      .catch(() => {
        /* unreadable thread: start fresh on the next message */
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
        if (a.type === 'done' && a.threadId) writeThread(key, a.threadId)
        dispatch(a)
      }, ctrl.signal)
    },
    [key],
  )

  const send = useCallback(
    (text: string) => {
      const message = text.trim()
      if (!message) return
      dispatch({ type: 'user_sent', text: message })
      return run((onEvent, signal) => streamChat({ threadId: threadRef.current, message }, onEvent, signal))
    },
    [run],
  )

  const confirm = useCallback(
    (approved: boolean) => {
      const threadId = threadRef.current
      if (!threadId) return
      dispatch({ type: 'confirm_clicked', approved })
      return run((onEvent, signal) => resumeChat({ threadId, approved }, onEvent, signal))
    },
    [run],
  )

  const rate = useCallback(async (id: string, logId: number, rating: 1 | -1) => {
    dispatch({ type: 'feedback', id, rating })
    await sendFeedback(logId, rating)
  }, [])

  const newThread = useCallback(() => {
    gen.current++
    abort.current?.abort()
    writeThread(key, null)
    dispatch({ type: 'reset' })
  }, [key])

  return { ...state, send, confirm, rate, newThread }
}
