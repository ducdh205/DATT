import { describe, expect, it } from 'vitest'
import { parseSSE } from './sse'

function streamOf(...chunks: string[]): ReadableStream<Uint8Array> {
  const enc = new TextEncoder()
  return new ReadableStream({
    start(c) {
      for (const ch of chunks) c.enqueue(enc.encode(ch))
      c.close()
    },
  })
}

async function collect(s: ReadableStream<Uint8Array>) {
  const out = []
  for await (const e of parseSSE(s)) out.push(e)
  return out
}

describe('parseSSE', () => {
  it('joins an event cut in half across two chunks', async () => {
    const events = await collect(streamOf('event: token\ndata: {"te', 'xt":"Xin"}\n\n'))
    expect(events).toHaveLength(1)
    expect(events[0].event).toBe('token')
    expect(events[0].data.text).toBe('Xin')
  })

  it('splits one chunk holding three events', async () => {
    const events = await collect(
      streamOf('event: token\ndata: {"text":"a"}\n\nevent: token\ndata: {"text":"b"}\n\nevent: done\ndata: {"threadId":"t1","logId":null}\n\n'),
    )
    expect(events.map((e) => e.event)).toEqual(['token', 'token', 'done'])
    expect(events[2].data.threadId).toBe('t1')
  })

  it('handles CRLF separators split between chunks and skips comment pings', async () => {
    const events = await collect(streamOf(': ping\r\n\r\nevent: token\r\ndata: {"text":"Xin"}\r\n\r', '\nevent: done\r\ndata: {}\r\n\r\n'))
    expect(events.map((e) => e.event)).toEqual(['token', 'done'])
    expect(events[0].data.text).toBe('Xin')
  })

  it('multibyte UTF-8 characters split across chunks decode correctly', async () => {
    const bytes = new TextEncoder().encode('event: token\ndata: {"text":"chào"}\n\n')
    const cut = bytes.indexOf(0xc3) + 1 // inside the 2-byte "à"
    const s = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(bytes.slice(0, cut))
        c.enqueue(bytes.slice(cut))
        c.close()
      },
    })
    const events = await collect(s)
    expect(events[0].data.text).toBe('chào')
  })
})
