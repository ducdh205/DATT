import type { RoomSearchItem } from '../lib/types'

export type RoomCardData = RoomSearchItem

export type Source = { docId: string; title: string; homestayId?: number | null }

export type PendingAction = { toolCallId: string; tool: string; args: Record<string, unknown>; summary: string }

export type ConfirmState = 'pending' | 'approved' | 'rejected' | 'cancelled'

export type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  text: string
  status?: string
  rooms?: RoomCardData[]
  sources?: Source[]
  confirm?: { actions: PendingAction[]; state: ConfirmState }
  logId?: number
  feedback?: 1 | -1
  error?: string
}

export type ThreadHistory = {
  messages: { role: 'user' | 'assistant'; content: string }[]
  pendingConfirm: { actions: PendingAction[] } | null
}
