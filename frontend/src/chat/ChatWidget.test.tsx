import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../App'
import Layout from '../components/Layout'
import { mockApi, renderWithProviders } from '../test/render'
import ChatWidget from './ChatWidget'
import { useDuc } from './DucContext'

const guest = { id: 11, name: 'Hồ Văn Hà', email: 'khach@gmail.com', role: 'guest' }

function sse(...events: [string, unknown][]): Response {
  const body = events.map(([e, d]) => `event: ${e}\r\ndata: ${JSON.stringify(d)}\r\n\r\n`).join('')
  return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } })
}

const confirmAction = { toolCallId: 'c1', tool: 'create_booking', args: {}, summary: 'Đặt Phòng Mây, 20/12–22/12, 2 khách' }
const cancelAction = { toolCallId: 'c2', tool: 'cancel_booking', args: {}, summary: 'Hủy đơn HS7K2P9Q' }

async function openWidget() {
  await userEvent.click(await screen.findByRole('button', { name: /Hỏi Đức/ }))
  return screen.getByRole('dialog', { name: 'Trợ lý Đức' })
}

/** A page that asks Đức from outside the drawer, like the home page's ask box. */
function Probe() {
  const { ask } = useDuc()
  return (
    <>
      <button type="button" onClick={() => ask('Hỏi thứ nhất')}>probe-1</button>
      <button type="button" onClick={() => ask('Đà Lạt 2 người')}>probe-2</button>
      <Link to="/rooms">go-room</Link>
    </>
  )
}

function renderWithProbe() {
  renderWithProviders(
    <Routes>
      <Route element={<Layout chat={<ChatWidget />} />}>
        <Route path="/" element={<Probe />} />
        <Route path="/rooms" element={<p>room page</p>} />
      </Route>
    </Routes>,
  )
}

const chatCalls = (spy: ReturnType<typeof mockApi>) =>
  spy.mock.calls.filter(([input, init]) => String(input).endsWith('/ai/chat') && (init?.method ?? 'GET') === 'POST')

const phoneScreen = (matches: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches, media: query, addEventListener() {}, removeEventListener() {} }))

describe('ChatWidget (Đức)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('on a phone, following a link (e.g. a room card) closes the full-screen drawer so the page is visible', async () => {
    phoneScreen(true)
    mockApi({ 'POST /ai/chat': () => sse(['token', { text: 'Có 2 phòng nè' }], ['done', { threadId: 't9' }]) })
    renderWithProbe()
    await userEvent.click(await screen.findByRole('button', { name: 'probe-2' }))
    await within(screen.getByRole('dialog', { name: 'Trợ lý Đức' })).findByText('Có 2 phòng nè')
    await userEvent.click(screen.getByRole('link', { name: 'go-room' }))
    expect(await screen.findByText('room page')).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Trợ lý Đức' })).toBeNull()
    expect(document.body.style.overflow).toBe('')
  })

  it('on a wide screen, the drawer stays open while the guest browses', async () => {
    phoneScreen(false)
    mockApi({ 'POST /ai/chat': () => sse(['token', { text: 'Có 2 phòng nè' }], ['done', { threadId: 't9' }]) })
    renderWithProbe()
    await userEvent.click(await screen.findByRole('button', { name: 'probe-2' }))
    await within(screen.getByRole('dialog', { name: 'Trợ lý Đức' })).findByText('Có 2 phòng nè')
    await userEvent.click(screen.getByRole('link', { name: 'go-room' }))
    expect(await screen.findByText('room page')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Trợ lý Đức' })).toBeInTheDocument()
  })

  it('streams a reply, shows a booking card with "Đặt ngay", and resumes with the clicked answer', async () => {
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
    expect(within(w).getByRole('button', { name: 'Để sau' })).toBeInTheDocument()
    expect(calls[0].body).toEqual({ message: 'đặt phòng giúp mình' })
    expect(localStorage.getItem('chat:anon')).toBe('t1')

    await userEvent.click(within(w).getByRole('button', { name: 'Đặt ngay' }))
    expect(await within(w).findByText('Đã đặt xong.')).toBeInTheDocument()
    expect(calls[1]).toEqual({ path: '/ai/chat/resume', body: { threadId: 't1', approved: true } })
    expect(within(w).getByText('Đã xác nhận')).toBeInTheDocument()
  })

  it('a failed reply offers "Thử lại" (no 👍👎), which asks the same question once more', async () => {
    let n = 0
    const spy = mockApi({
      'GET /api/rooms/search': [],
      'POST /ai/chat': () =>
        ++n === 1
          ? sse(['error', { message: 'Trợ lý gặp lỗi, bạn thử lại sau nhé.' }], ['done', { threadId: 't5', logId: 3 }])
          : sse(['token', { text: 'Có 3 phòng nè' }], ['done', { threadId: 't5', logId: 4 }]),
    })
    renderWithProviders(<AppRoutes />, '/')
    const w = await openWidget()
    await userEvent.type(within(w).getByLabelText('Tin nhắn'), 'Đà Lạt 2 người{Enter}')
    expect(await within(w).findByRole('alert')).toHaveTextContent('Trợ lý gặp lỗi')
    expect(within(w).queryByRole('button', { name: 'Câu trả lời hữu ích' })).toBeNull()

    await userEvent.click(within(w).getByRole('button', { name: 'Thử lại' }))
    expect(await within(w).findByText('Có 3 phòng nè')).toBeInTheDocument()
    expect(within(w).getAllByText('Đà Lạt 2 người')).toHaveLength(1)
    expect(within(w).queryByRole('alert')).toBeNull()
    expect(JSON.parse(String(chatCalls(spy)[1][1]?.body))).toEqual({ threadId: 't5', message: 'Đà Lạt 2 người' })
  })

  it('lists sources only when the reply cites them', async () => {
    const src = { items: [{ docId: 'd1', title: 'Chính sách hủy Nhà Mây', homestayId: 1 }] }
    let n = 0
    mockApi({
      'GET /api/rooms/search': [],
      'POST /ai/chat': () =>
        ++n === 1
          ? sse(['sources', src], ['token', { text: 'Mình chưa có thông tin về việc này.' }], ['done', { threadId: 't6' }])
          : sse(['sources', src], ['token', { text: 'Hủy trước 5 ngày được hoàn tiền [1].' }], ['done', { threadId: 't6' }]),
    })
    renderWithProviders(<AppRoutes />, '/')
    const w = await openWidget()
    await userEvent.type(within(w).getByLabelText('Tin nhắn'), 'hủy thế nào{Enter}')
    expect(await within(w).findByText('Mình chưa có thông tin về việc này.')).toBeInTheDocument()
    expect(within(w).queryByText('Chính sách hủy Nhà Mây')).toBeNull()
    await userEvent.type(within(w).getByLabelText('Tin nhắn'), 'còn Nhà Mây?{Enter}')
    expect(await within(w).findByText('Chính sách hủy Nhà Mây')).toBeInTheDocument()
  })

  it('keeps "Xác nhận" for a card that is not a booking', async () => {
    mockApi({
      'GET /api/rooms/search': [],
      'POST /ai/chat': () => sse(['confirm_required', { actions: [cancelAction] }], ['done', { threadId: 't2' }]),
    })
    renderWithProviders(<AppRoutes />, '/')
    const w = await openWidget()
    await userEvent.type(within(w).getByLabelText('Tin nhắn'), 'hủy đơn{Enter}')
    expect(await within(w).findByRole('button', { name: 'Xác nhận' })).toBeInTheDocument()
    expect(within(w).queryByRole('button', { name: 'Đặt ngay' })).toBeNull()
  })

  it('greets as Đức with four suggestion chips, focuses the message box, labels the reset button', async () => {
    mockApi({ 'GET /api/rooms/search': [] })
    renderWithProviders(<AppRoutes />, '/')
    const w = await openWidget()
    expect(within(w).getByText(/mình là/)).toBeInTheDocument()
    expect(within(within(w).getByRole('group', { name: 'Gợi ý' })).getAllByRole('button')).toHaveLength(4)
    expect(within(w).getByLabelText('Tin nhắn')).toHaveFocus()
    expect(within(w).getByRole('button', { name: 'Cuộc trò chuyện mới' })).toBeInTheDocument()
  })

  it('closes with Escape and shows the "Hỏi Đức" button again', async () => {
    mockApi({ 'GET /api/rooms/search': [] })
    renderWithProviders(<AppRoutes />, '/')
    await openWidget()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Trợ lý Đức' })).toBeNull()
    expect(screen.getByRole('button', { name: /Hỏi Đức/ })).toBeInTheDocument()
  })

  it('ask() from a page opens the drawer and sends the question', async () => {
    const spy = mockApi({ 'POST /ai/chat': () => sse(['token', { text: 'Có 2 phòng nè' }], ['done', { threadId: 't3' }]) })
    renderWithProbe()
    await userEvent.click(await screen.findByRole('button', { name: 'probe-2' }))
    const w = screen.getByRole('dialog', { name: 'Trợ lý Đức' })
    expect(await within(w).findByText('Có 2 phòng nè')).toBeInTheDocument()
    expect(JSON.parse(String(chatCalls(spy)[0][1]?.body))).toEqual({ message: 'Đà Lạt 2 người' })
  })

  it('ask() while Đức is still answering puts the question in the message box instead of losing it', async () => {
    const spy = mockApi({ 'POST /ai/chat': () => new Promise<Response>(() => {}) })
    renderWithProbe()
    await userEvent.click(await screen.findByRole('button', { name: 'probe-1' }))
    await userEvent.click(screen.getByRole('button', { name: 'probe-2' }))
    const w = screen.getByRole('dialog', { name: 'Trợ lý Đức' })
    await waitFor(() => expect(within(w).getByLabelText('Tin nhắn')).toHaveValue('Đà Lạt 2 người'))
    expect(chatCalls(spy)).toHaveLength(1)
  })

  it('ask() while the saved conversation is loading sends after it loaded, and the question stays', async () => {
    localStorage.setItem('chat:anon', 'tA')
    let release: (r: Response) => void = () => {}
    const spy = mockApi({
      'GET /ai/threads/': () => new Promise<Response>((r) => (release = r)),
      'POST /ai/chat': () => sse(['token', { text: 'Trả lời' }], ['done', { threadId: 'tA' }]),
    })
    renderWithProbe()
    await userEvent.click(await screen.findByRole('button', { name: 'probe-2' }))
    expect(chatCalls(spy)).toHaveLength(0)
    release(new Response(JSON.stringify({ messages: [{ role: 'user', content: 'Tin cũ' }], pendingConfirm: null })))
    const w = screen.getByRole('dialog', { name: 'Trợ lý Đức' })
    expect(await within(w).findByText('Trả lời')).toBeInTheDocument()
    expect(within(w).getByText('Tin cũ')).toBeInTheDocument()
    expect(within(w).getByText('Đà Lạt 2 người')).toBeInTheDocument()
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
