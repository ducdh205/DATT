import { describe, expect, it } from 'vitest'
import { chatReducer, initialChatState, type ChatState } from './chatReducer'

const confirm = { actions: [{ toolCallId: 'c1', tool: 'create_booking', args: {}, summary: 'Đặt phòng 12, 20/12–22/12' }] }

function run(...actions: Parameters<typeof chatReducer>[1][]): ChatState {
  return actions.reduce(chatReducer, initialChatState)
}

const last = (s: ChatState) => s.messages[s.messages.length - 1]

describe('chatReducer', () => {
  it('appends streamed tokens to the assistant reply', () => {
    const s = run({ type: 'user_sent', text: 'hi', threadId: 't1' }, { type: 'token', text: 'Xin' }, { type: 'token', text: ' chào' })
    expect(s.messages[0]).toMatchObject({ role: 'user', text: 'hi' })
    expect(last(s)).toMatchObject({ role: 'assistant', text: 'Xin chào' })
  })

  it('replace swaps the whole text (output guard)', () => {
    const s = run({ type: 'user_sent', text: 'hi', threadId: 't1' }, { type: 'token', text: 'Xin chào 0901234567' }, { type: 'replace', text: 'A' })
    expect(last(s).text).toBe('A')
  })

  it('a new message cancels a pending confirm card', () => {
    let s = run({ type: 'user_sent', text: 'đặt phòng', threadId: 't1' }, { type: 'confirm_required', actions: confirm.actions }, { type: 'done', threadId: 't1', logId: 5 })
    expect(last(s).confirm?.state).toBe('pending')
    s = chatReducer(s, { type: 'user_sent', text: 'thôi, tìm phòng khác', threadId: 't1' })
    expect(s.messages[1].confirm?.state).toBe('cancelled')
  })

  it('tool_end clears the tool status line', () => {
    let s = run({ type: 'user_sent', text: 'x', threadId: 't1' }, { type: 'tool_start', tool: 'search_rooms', label: 'Đang tìm phòng phù hợp...' })
    expect(last(s).status).toBe('Đang tìm phòng phù hợp...')
    s = chatReducer(s, { type: 'tool_end', tool: 'search_rooms', ok: true })
    expect(last(s).status).toBeUndefined()
  })

  it('confirm_clicked marks the card and opens a new reply for the resumed run', () => {
    const s = run(
      { type: 'user_sent', text: 'đặt', threadId: 't1' },
      { type: 'confirm_required', actions: confirm.actions },
      { type: 'done', threadId: 't1', logId: null },
      { type: 'confirm_clicked', approved: true },
      { type: 'token', text: 'Đã đặt xong' },
    )
    expect(s.messages[1].confirm?.state).toBe('approved')
    expect(last(s)).toMatchObject({ role: 'assistant', text: 'Đã đặt xong' })
    expect(s.streaming).toBe(true)
  })

  it('done stores threadId and logId and stops streaming; rooms and sources attach to the reply', () => {
    const s = run(
      { type: 'user_sent', text: 'x', threadId: 't1' },
      { type: 'rooms', items: [{ id: 1 } as never] },
      { type: 'sources', items: [{ docId: 'd1', title: 'Nội quy', homestayId: 3 }] },
      { type: 'done', threadId: 't9', logId: 42 },
    )
    expect(s.threadId).toBe('t9')
    expect(s.streaming).toBe(false)
    expect(last(s)).toMatchObject({ logId: 42, rooms: [{ id: 1 }], sources: [{ docId: 'd1' }] })
  })

  it('error sets the message error and stops streaming', () => {
    const s = run({ type: 'user_sent', text: 'x', threadId: 't1' }, { type: 'error', message: 'Trợ lý gặp lỗi' })
    expect(last(s).error).toBe('Trợ lý gặp lỗi')
    expect(s.streaming).toBe(false)
  })

  it('loaded restores history with a pending confirm on the last reply', () => {
    const s = chatReducer(initialChatState, {
      type: 'loaded',
      threadId: 't1',
      messages: [
        { role: 'user', content: 'đặt' },
        { role: 'assistant', content: 'Bạn xác nhận nhé' },
      ],
      pendingConfirm: confirm,
    })
    expect(s.threadId).toBe('t1')
    expect(s.messages).toHaveLength(2)
    expect(last(s).confirm?.state).toBe('pending')
  })

  it('sources of a second lookup follow the first, so [n] still points at the n-th source', () => {
    const s = run(
      { type: 'user_sent', text: 'so sánh', threadId: 't1' },
      { type: 'sources', items: [{ docId: 'a', title: 'A' }] },
      { type: 'sources', items: [{ docId: 'b', title: 'B' }] },
    )
    expect(last(s).sources?.map((source) => source.docId)).toEqual(['a', 'b'])
  })

  it('loaded brings back cards, booking and rating; a question cut off by the reload can be asked again', () => {
    const s = chatReducer(initialChatState, {
      type: 'loaded',
      threadId: 't1',
      messages: [
        { role: 'user', content: 'tìm phòng' },
        { role: 'assistant', content: 'Có 1 phòng', rooms: [{ id: 1 } as never], logId: 4, feedback: 1 },
        { role: 'user', content: 'còn chỗ nào nữa' },
      ],
      pendingConfirm: null,
    })
    expect(s.messages[1]).toMatchObject({ text: 'Có 1 phòng', rooms: [{ id: 1 }], logId: 4, feedback: 1 })
    expect(last(s)).toMatchObject({ role: 'assistant', error: 'Câu này chưa được trả lời xong.' })
  })
})
