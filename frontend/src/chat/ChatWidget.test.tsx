import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AppRoutes } from '../App'
import { mockApi, renderWithProviders } from '../test/render'

const guest = { id: 11, name: 'Hồ Văn Hà', email: 'guest1@homestay.local', role: 'guest' }

function sse(...events: [string, unknown][]): Response {
  const body = events.map(([e, d]) => `event: ${e}\r\ndata: ${JSON.stringify(d)}\r\n\r\n`).join('')
  return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } })
}

const confirmAction = { toolCallId: 'c1', tool: 'create_booking', args: {}, summary: 'Đặt Phòng Mây, 20/12–22/12, 2 khách' }

async function openWidget() {
  await userEvent.click(await screen.findByRole('button', { name: /Hỏi trợ lý/ }))
  return screen.getByRole('region', { name: 'Trợ lý ảo' })
}

describe('ChatWidget', () => {
  it('streams a reply, shows a confirm card, and resumes with the clicked answer', async () => {
    const calls: { path: string; body: unknown }[] = []
    mockApi({
      'GET /api/rooms/search': [],
      'POST /ai/chat/resume': (path: string, init?: RequestInit) => {
        calls.push({ path, body: JSON.parse(String(init?.body)) })
        return sse(['token', { text: 'Đã đặt xong.' }], ['done', { threadId: 't1', logId: 8 }])
      },
      'POST /ai/chat': (path: string, init?: RequestInit) => {
        calls.push({ path, body: JSON.parse(String(init?.body)) })
        return sse(
          ['token', { text: 'Xin' }],
          ['token', { text: ' chào' }],
          ['confirm_required', { actions: [confirmAction] }],
          ['done', { threadId: 't1', logId: 7 }],
        )
      },
    })
    renderWithProviders(<AppRoutes />, '/')
    const w = await openWidget()
    await userEvent.type(within(w).getByLabelText('Tin nhắn'), 'đặt phòng giúp mình{Enter}')

    expect(await within(w).findByText('Xin chào')).toBeInTheDocument()
    expect(within(w).getByText(confirmAction.summary)).toBeInTheDocument()
    expect(calls[0].body).toEqual({ message: 'đặt phòng giúp mình' })
    expect(localStorage.getItem('chat:anon')).toBe('t1')

    await userEvent.click(within(w).getByRole('button', { name: 'Xác nhận' }))
    expect(await within(w).findByText('Đã đặt xong.')).toBeInTheDocument()
    expect(calls[1]).toEqual({ path: '/ai/chat/resume', body: { threadId: 't1', approved: true } })
    expect(within(w).getByText('Đã xác nhận')).toBeInTheDocument()
  })

  it('shows only the signed-in user thread and switches thread on logout', async () => {
    localStorage.setItem('token', 'tok')
    localStorage.setItem('chat:11', 'tB')
    localStorage.setItem('chat:anon', 'tA')
    const fetched: string[] = []
    mockApi({
      'GET /api/auth/me': guest,
      'GET /api/rooms/search': [],
      'GET /ai/threads/': (path: string) => {
        fetched.push(path)
        const who = path.endsWith('/tB') ? 'Tin của Hà' : 'Tin ẩn danh'
        return new Response(JSON.stringify({ messages: [{ role: 'user', content: who }], pendingConfirm: null }))
      },
    })
    renderWithProviders(<AppRoutes />, '/')
    await screen.findByTestId('current-user')
    const w = await openWidget()
    expect(await within(w).findByText('Tin của Hà')).toBeInTheDocument()
    expect(fetched).toEqual(['/ai/threads/tB'])

    await userEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }))
    expect(await within(w).findByText('Tin ẩn danh')).toBeInTheDocument()
    await waitFor(() => expect(within(w).queryByText('Tin của Hà')).not.toBeInTheDocument())
  })
})
