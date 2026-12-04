import type { ChatMessage } from './types'

export type DucMood = 'greet' | 'thinking' | 'happy' | 'sorry'

/**
 * Đức's face for an assistant message, from events the chat already has.
 * `prev` is the message before it: confirming a card marks that card approved and starts a NEW reply,
 * so "booking done" shows on the reply after an approved create_booking card, and only if it did not fail.
 */
export function ducMood(msg: ChatMessage, live: boolean, prev?: ChatMessage): DucMood {
  if (live) return 'thinking'
  if (msg.error || (msg.rooms && msg.rooms.length === 0)) return 'sorry'
  const booked = prev?.confirm?.state === 'approved' && prev.confirm.actions.length > 0 && prev.confirm.actions.every((a) => a.tool === 'create_booking')
  return booked ? 'happy' : 'greet'
}
