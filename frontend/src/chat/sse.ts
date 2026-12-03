export type SSEEvent = { event: string; data: any } // eslint-disable-line @typescript-eslint/no-explicit-any

// An event ends at a blank line; sse-starlette writes CRLF line endings, other servers LF.
const BOUNDARY = /\r\n\r\n|\n\n|\r\r/

function parseBlock(block: string): SSEEvent | null {
  let event = 'message'
  const data: string[] = []
  for (const line of block.split(/\r\n|\n|\r/)) {
    if (!line || line.startsWith(':')) continue // comment (keep-alive ping)
    const i = line.indexOf(':')
    const field = i < 0 ? line : line.slice(0, i)
    let value = i < 0 ? '' : line.slice(i + 1)
    if (value.startsWith(' ')) value = value.slice(1)
    if (field === 'event') event = value
    else if (field === 'data') data.push(value)
  }
  if (!data.length) return null
  const raw = data.join('\n')
  try {
    return { event, data: JSON.parse(raw) }
  } catch {
    return { event, data: raw }
  }
}

/** Reads an SSE byte stream; events cut across TCP chunks stay in the buffer until their blank line arrives. */
export async function* parseSSE(stream: ReadableStream<Uint8Array>): AsyncGenerator<SSEEvent> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let buf = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      buf += done ? decoder.decode() : decoder.decode(value, { stream: true })
      for (let m = BOUNDARY.exec(buf); m; m = BOUNDARY.exec(buf)) {
        // a trailing "\r" might be the first half of "\r\n": wait for the next chunk
        if (!done && m[0] === '\r\r' && m.index + 2 === buf.length) break
        const ev = parseBlock(buf.slice(0, m.index))
        buf = buf.slice(m.index + m[0].length)
        if (ev) yield ev
      }
      if (done) break
    }
    const tail = buf.trim() ? parseBlock(buf) : null
    if (tail) yield tail
  } finally {
    reader.releaseLock()
  }
}
