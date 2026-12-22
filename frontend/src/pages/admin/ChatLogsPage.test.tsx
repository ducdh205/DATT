import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { json, mockApi, renderWithProviders } from '../../test/render'
import ChatLogsPage from './ChatLogsPage'

const log = {
  id: 1,
  threadId: 'u11:abc',
  userId: 11,
  role: 'guest',
  intent: 'knowledge',
  userMessage: 'Chính sách hủy ở Mây Homestay?',
  answer: 'Hủy miễn phí trước 5 ngày [1].',
  toolsCalled: ['search_knowledge'],
  latencyMs: 2300,
  firstTokenMs: 800,
  tokensIn: 900,
  tokensOut: 60,
  cached: false,
  feedback: -1,
  createdAt: '2026-12-01T03:00:00.000Z',
}

describe('ChatLogsPage', () => {
  it('filtering by 👎 requests feedback=-1', async () => {
    const paths: string[] = []
    mockApi({
      'GET /api/admin/chat-logs': (path: string) => {
        paths.push(path)
        return json(200, { data: [log], meta: { page: 1, limit: 50, total: 1 } })
      },
    })
    renderWithProviders(<ChatLogsPage />)
    expect(await screen.findByText('Chính sách hủy ở Mây Homestay?')).toBeInTheDocument()
    expect(paths[0]).not.toContain('feedback=')

    await userEvent.selectOptions(screen.getByLabelText('Phản hồi'), '-1')
    await waitFor(() => expect(paths.some((p) => p.includes('feedback=-1'))).toBe(true))
  })

  it('opens the whole conversation of one question, oldest first', async () => {
    const earlier = { ...log, id: 0, userMessage: 'Có homestay nào ở Đà Lạt?', answer: 'Có 12 chỗ nhé.', feedback: null }
    mockApi({
      'GET /api/admin/chat-logs': () => json(200, { data: [log], meta: { page: 1, limit: 20, total: 1 } }),
      'GET /api/admin/chat-logs?threadId=u11%3Aabc': () => json(200, { data: [log, earlier], meta: { page: 1, limit: 50, total: 2 } }),
    })
    renderWithProviders(<ChatLogsPage />)
    await userEvent.click(await screen.findByText('Chính sách hủy ở Mây Homestay?'))
    await userEvent.click(screen.getByRole('button', { name: 'Xem cả cuộc trò chuyện' }))
    const turns = within(await screen.findByRole('list', { name: 'Cả cuộc trò chuyện' })).getAllByRole('listitem')
    expect(turns).toHaveLength(2)
    expect(turns[0]).toHaveTextContent('Có homestay nào ở Đà Lạt?')
    expect(turns[0]).toHaveTextContent('Có 12 chỗ nhé.')
    expect(turns[1]).toHaveAttribute('aria-current', 'true')
  })
})
