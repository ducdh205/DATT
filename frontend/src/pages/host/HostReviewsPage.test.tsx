import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { json, mockApi, renderWithProviders } from '../../test/render'
import HostReviewsPage from './HostReviewsPage'

const review = {
  id: 7,
  rating: 2,
  comment: 'Vòi nước bị rỉ',
  createdAt: '2026-12-04T08:00:00.000Z',
  guestName: 'Nguyễn Thị Hoa',
  roomName: 'Phòng Gác Mái',
  bookingCode: 'HS7K2P9Q',
  homestay: { id: 3, name: 'Mây Núi' },
  hostReply: null as string | null,
}

describe('HostReviewsPage', () => {
  it('lists reviews and saves a reply', async () => {
    let current = review
    const sent: unknown[] = []
    mockApi({
      'GET /api/host/homestays': [{ id: 3, name: 'Mây Núi' }],
      'GET /api/host/reviews': () => json(200, { data: [current], meta: { page: 1, limit: 20, total: 1 } }),
      'PUT /api/reviews/7/reply': (_path: string, init?: RequestInit) => {
        sent.push(JSON.parse(String(init?.body)))
        current = { ...review, hostReply: 'Chúng tôi đã sửa' }
        return json(200, { data: current })
      },
    })
    renderWithProviders(<HostReviewsPage />, '/host/reviews')
    expect(await screen.findByText('Vòi nước bị rỉ')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'HS7K2P9Q' })).toHaveAttribute('href', '/host/bookings?code=HS7K2P9Q')
    await userEvent.click(screen.getByRole('button', { name: 'Trả lời' }))
    expect(screen.getByRole('button', { name: 'Gửi trả lời' })).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Trả lời Nguyễn Thị Hoa'), ' Chúng tôi đã sửa ')
    await userEvent.click(screen.getByRole('button', { name: 'Gửi trả lời' }))
    expect(await screen.findByRole('button', { name: 'Sửa câu trả lời' })).toBeInTheDocument()
    expect(screen.getByText('Chúng tôi đã sửa')).toBeInTheDocument()
    expect(sent).toEqual([{ reply: 'Chúng tôi đã sửa' }])
  })

  it('"Chưa trả lời" asks the server for those only', async () => {
    const paths: string[] = []
    mockApi({
      'GET /api/host/homestays': [],
      'GET /api/host/reviews': (path: string) => {
        paths.push(path)
        return json(200, { data: [], meta: { page: 1, limit: 20, total: 0 } })
      },
    })
    renderWithProviders(<HostReviewsPage />, '/host/reviews')
    expect(await screen.findByText(/Chưa có đánh giá nào/)).toBeInTheDocument()
    await userEvent.click(within(screen.getByRole('group', { name: 'Trả lời' })).getByRole('button', { name: 'Chưa trả lời' }))
    expect(await screen.findByText('Không có đánh giá nào phù hợp.')).toBeInTheDocument()
    expect(paths[paths.length - 1]).toContain('unanswered=true')
  })
})
