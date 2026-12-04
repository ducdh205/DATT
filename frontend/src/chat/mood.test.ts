import { describe, expect, it } from 'vitest'
import { ducMood } from './mood'
import type { ChatMessage, PendingAction } from './types'

const reply = (over: Partial<ChatMessage> = {}): ChatMessage => ({ id: 'a', role: 'assistant', text: 'Chào bạn', ...over })
const action = (tool: string): PendingAction => ({ toolCallId: tool, tool, args: {}, summary: tool })
const approvedCard = (tool: string) => reply({ id: 'p', confirm: { actions: [action(tool)], state: 'approved' } })

describe('ducMood', () => {
  it('is thinking while the reply streams', () => {
    expect(ducMood(reply({ text: '' }), true)).toBe('thinking')
  })

  it('is sorry when the reply failed', () => {
    expect(ducMood(reply({ error: 'Lỗi mạng' }), false)).toBe('sorry')
  })

  it('is sorry when a room search found nothing', () => {
    expect(ducMood(reply({ rooms: [] }), false)).toBe('sorry')
  })

  it('is happy on the reply that follows an approved booking', () => {
    expect(ducMood(reply({ text: 'Đã đặt xong.' }), false, approvedCard('create_booking'))).toBe('happy')
  })

  it('is not happy after approving another action (e.g. a cancellation)', () => {
    expect(ducMood(reply({ text: 'Đã hủy.' }), false, approvedCard('cancel_booking'))).toBe('greet')
  })

  it('is sorry, not happy, when the booking itself failed after approval', () => {
    expect(ducMood(reply({ error: 'Phòng đã hết' }), false, approvedCard('create_booking'))).toBe('sorry')
  })

  it('is not happy on the approved card itself', () => {
    expect(ducMood(approvedCard('create_booking'), false)).toBe('greet')
  })

  it('greets otherwise', () => {
    expect(ducMood(reply(), false)).toBe('greet')
  })
})
