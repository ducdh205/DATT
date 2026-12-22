import type { AskedStay, ChatMessage, NewBooking, PendingAction, RoomCardData, Source, ThreadHistory } from './types'

export type ChatState = { threadId?: string; messages: ChatMessage[]; streaming: boolean }

export type ChatAction =
  | { type: 'user_sent'; text: string; threadId: string }
  | { type: 'token'; text: string }
  | { type: 'replace'; text: string }
  | { type: 'tool_start'; tool: string; label: string }
  | { type: 'tool_end'; tool: string; ok: boolean }
  | { type: 'rooms'; items: RoomCardData[]; stay?: AskedStay }
  | { type: 'booking'; booking: NewBooking }
  | { type: 'sources'; items: Source[] }
  | { type: 'confirm_required'; actions: PendingAction[] }
  | { type: 'confirm_clicked'; approved: boolean }
  | { type: 'done'; threadId?: string | null; logId?: number | null }
  | { type: 'error'; message: string }
  | { type: 'stopped' }
  | { type: 'feedback'; id: string; rating: 1 | -1 }
  | ({ type: 'loaded'; threadId: string } & ThreadHistory)
  | { type: 'drop_last_turn' }
  | { type: 'reset' }

export const initialChatState: ChatState = { messages: [], streaming: false }

const STOPPED_TEXT = 'Đã dừng câu trả lời này.'
const CUT_OFF_TEXT = 'Câu này chưa được trả lời xong.'

let seq = 0
const newId = () => `m${Date.now().toString(36)}${(seq++).toString(36)}`
const assistant = (): ChatMessage => ({ id: newId(), role: 'assistant', text: '' })

/** Applies `fn` to the reply being streamed (the last assistant message). */
function patchLast(s: ChatState, fn: (m: ChatMessage) => ChatMessage): ChatState {
  const i = s.messages.length - 1
  if (i < 0 || s.messages[i].role !== 'assistant') return s
  const messages = s.messages.slice()
  messages[i] = fn(messages[i])
  return { ...s, messages }
}

/** Pending confirm cards end in `to` (a typed message means "no"; clicking means yes/no). */
function settleConfirms(messages: ChatMessage[], to: 'approved' | 'rejected' | 'cancelled'): ChatMessage[] {
  return messages.map((m) => (m.confirm?.state === 'pending' ? { ...m, confirm: { ...m.confirm, state: to } } : m))
}

export function chatReducer(s: ChatState, a: ChatAction): ChatState {
  switch (a.type) {
    case 'user_sent':
      return {
        ...s,
        threadId: a.threadId,
        streaming: true,
        messages: [...settleConfirms(s.messages, 'cancelled'), { id: newId(), role: 'user', text: a.text }, assistant()],
      }
    case 'confirm_clicked':
      return { ...s, streaming: true, messages: [...settleConfirms(s.messages, a.approved ? 'approved' : 'rejected'), assistant()] }
    case 'token':
      return patchLast(s, (m) => ({ ...m, text: m.text + a.text }))
    case 'replace':
      return patchLast(s, (m) => ({ ...m, text: a.text }))
    case 'tool_start':
      return patchLast(s, (m) => ({ ...m, status: a.label }))
    case 'tool_end':
      return patchLast(s, (m) => ({ ...m, status: undefined }))
    case 'rooms':
      return patchLast(s, (m) => ({ ...m, rooms: a.items, stay: a.stay }))
    case 'booking':
      return patchLast(s, (m) => ({ ...m, booking: a.booking }))
    case 'sources':
      return patchLast(s, (m) => ({ ...m, sources: [...(m.sources ?? []), ...a.items] })) // tra cứu nhiều lần thì số [n] nối tiếp nhau
    case 'confirm_required':
      return patchLast(s, (m) => ({ ...m, status: undefined, confirm: { actions: a.actions, state: 'pending' } }))
    case 'done': {
      const next = patchLast(s, (m) => ({ ...m, status: undefined, ...(a.logId != null ? { logId: a.logId } : {}) }))
      return { ...next, streaming: false, threadId: a.threadId ?? s.threadId }
    }
    case 'error':
      return { ...patchLast(s, (m) => ({ ...m, status: undefined, error: a.message })), streaming: false }
    case 'stopped':
      return { ...patchLast(s, (m) => ({ ...m, status: undefined, error: STOPPED_TEXT })), streaming: false }
    case 'feedback':
      return { ...s, messages: s.messages.map((m) => (m.id === a.id ? { ...m, feedback: a.rating } : m)) }
    case 'loaded': {
      const messages: ChatMessage[] = a.messages.map(({ content, feedback, ...rest }) => ({ ...rest, id: newId(), text: content, feedback: feedback ?? undefined }))
      if (a.pendingConfirm) {
        const lastMsg = messages[messages.length - 1]
        const confirm = { actions: a.pendingConfirm.actions, state: 'pending' as const }
        if (lastMsg?.role === 'assistant') messages[messages.length - 1] = { ...lastMsg, confirm }
        else messages.push({ ...assistant(), confirm })
      } else if (messages[messages.length - 1]?.role === 'user') {
        messages.push({ ...assistant(), error: CUT_OFF_TEXT }) // trang được tải lại khi Đức đang trả lời: cho khách hỏi lại
      }
      return { threadId: a.threadId, messages, streaming: false }
    }
    case 'drop_last_turn': {
      // "Thử lại": forget the last question and its failed reply; the question is then sent again.
      const i = s.messages.map((m) => m.role).lastIndexOf('user')
      return i < 0 ? s : { ...s, messages: s.messages.slice(0, i) }
    }
    case 'reset':
      return initialChatState
  }
}
