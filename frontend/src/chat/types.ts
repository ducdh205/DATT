import type { RoomSearchItem } from '../lib/types'

export type RoomCardData = RoomSearchItem

export type Source = { docId: string; title: string; homestayId?: number | null }

export type PendingAction = { toolCallId: string; tool: string; args: Record<string, unknown>; summary: string }

export type ConfirmState = 'pending' | 'approved' | 'rejected' | 'cancelled'

/** Kỳ ở khách đã hỏi, để thẻ phòng mở ra đúng ngày và đúng giá Đức vừa báo. */
export type AskedStay = { checkIn?: string | null; checkOut?: string | null; guests?: number | null }

/** Đơn Đức vừa đặt giúp khách. */
export type NewBooking = { id: number; code: string; status: string }

export type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  text: string
  status?: string
  rooms?: RoomCardData[]
  stay?: AskedStay
  booking?: NewBooking
  sources?: Source[]
  confirm?: { actions: PendingAction[]; state: ConfirmState }
  logId?: number
  feedback?: 1 | -1
  error?: string
}

export type ThreadHistory = {
  messages: (Pick<ChatMessage, 'role' | 'rooms' | 'stay' | 'sources' | 'booking' | 'logId'> & { content: string; feedback?: 1 | -1 | null })[]
  pendingConfirm: { actions: PendingAction[] } | null
}
