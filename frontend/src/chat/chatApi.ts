import { AI_URL, addAuthHeader } from '../lib/api'
import { parseSSE, type SSEEvent } from './sse'
import type { ThreadHistory } from './types'

export type OnEvent = (e: SSEEvent) => void

function headers(json = true): Headers {
  const h = new Headers()
  if (json) h.set('Content-Type', 'application/json')
  return addAuthHeader(h)
}

/** POSTs to an SSE endpoint and feeds each event to onEvent. Transport failures surface as an `error` event. */
async function postStream(path: string, body: unknown, onEvent: OnEvent, signal?: AbortSignal): Promise<void> {
  let res: Response
  try {
    res = await fetch(AI_URL + path, { method: 'POST', headers: headers(), body: JSON.stringify(body), signal })
  } catch (e) {
    if ((e as Error).name === 'AbortError') return
    onEvent({ event: 'error', data: { code: 'NETWORK', message: 'Không kết nối được trợ lý, bạn thử lại sau nhé.' } })
    return
  }
  if (!res.ok || !res.body) {
    onEvent({ event: 'error', data: { code: `HTTP_${res.status}`, message: 'Trợ lý đang bận, bạn thử lại sau nhé.' } })
    return
  }
  let sawDone = false
  try {
    for await (const e of parseSSE(res.body)) {
      if (e.event === 'done') sawDone = true
      onEvent(e)
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return
  }
  if (!sawDone) onEvent({ event: 'error', data: { code: 'STREAM_CUT', message: 'Kết nối bị ngắt giữa chừng, bạn thử lại nhé.' } })
}

export function streamChat(input: { threadId?: string; message: string }, onEvent: OnEvent, signal?: AbortSignal) {
  return postStream('/chat', input, onEvent, signal)
}

export function resumeChat(input: { threadId: string; approved: boolean }, onEvent: OnEvent, signal?: AbortSignal) {
  return postStream('/chat/resume', input, onEvent, signal)
}

export async function fetchThread(threadId: string, signal?: AbortSignal): Promise<ThreadHistory> {
  const res = await fetch(`${AI_URL}/threads/${encodeURIComponent(threadId)}`, { headers: headers(false), signal })
  if (!res.ok) throw new Error(`HTTP_${res.status}`)
  return res.json()
}

/** Vừa đăng nhập: chuyển cuộc trò chuyện lúc chưa đăng nhập sang tài khoản. Trả về false nếu không chuyển được. */
export async function claimThread(threadId: string): Promise<boolean> {
  try {
    const res = await fetch(`${AI_URL}/threads/${encodeURIComponent(threadId)}/claim`, { method: 'POST', headers: headers(false) })
    return res.ok && (await res.json()).claimed === true
  } catch {
    return false
  }
}

export async function sendFeedback(logId: number, rating: 1 | -1): Promise<boolean> {
  try {
    const res = await fetch(`${AI_URL}/feedback`, { method: 'POST', headers: headers(), body: JSON.stringify({ logId, rating }) })
    return res.ok
  } catch {
    return false
  }
}
