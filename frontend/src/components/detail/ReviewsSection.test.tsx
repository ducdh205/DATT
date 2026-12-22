import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { json, mockApi, renderWithProviders } from '../../test/render'
import ReviewsSection from './ReviewsSection'

const review = (id: number) => ({
  id,
  rating: 5,
  comment: `Bình luận ${id}`,
  createdAt: '2026-12-04T08:00:00.000Z',
  roomName: 'Phòng Gác Mái',
  guestName: 'H. P. Thảo',
})
const DIST = { '5': 9, '4': 2, '3': 1, '2': 0, '1': 0 }

/** Two pages: 6 then 1 review (7 in all). Returns the fetch spy. */
function mockReviews(total = 7) {
  return mockApi({
    'GET /api/homestays/3/reviews': (url: string) => {
      const page = Number(new URL(url, 'http://x').searchParams.get('page') ?? 1)
      const ids = page === 1 ? [1, 2, 3, 4, 5, 6].slice(0, total) : [7]
      return json(200, { data: ids.map(review), meta: { page, limit: 6, total, distribution: DIST } })
    },
  })
}

describe('ReviewsSection', () => {
  it('shows the score, its label, star bars and review cards', async () => {
    mockReviews()
    renderWithProviders(<ReviewsSection homestayId={3} rating={4.9} reviewCount={12} />)
    expect(await screen.findByText('Bình luận 1')).toBeInTheDocument()
    expect(screen.getByText('4,9')).toBeInTheDocument()
    expect(screen.getByText('Tuyệt vời')).toBeInTheDocument()
    expect(screen.getByText('12 đánh giá từ khách đã ở')).toBeInTheDocument()
    const bars = screen.getByRole('list', { name: 'Phân bố số sao' })
    expect(within(bars).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['5 sao9', '4 sao2', '3 sao1', '2 sao0', '1 sao0'])
    const cards = screen.getAllByRole('article')
    expect(cards).toHaveLength(6)
    expect(within(cards[0]).getByText('H. P. Thảo')).toBeInTheDocument()
    expect(within(cards[0]).getByText('Phòng Gác Mái')).toBeInTheDocument()
    expect(within(cards[0]).getByText('04/12/2026')).toBeInTheDocument()
  })

  it('"Hiển thị thêm" loads the next page and disappears at the end', async () => {
    const spy = mockReviews()
    renderWithProviders(<ReviewsSection homestayId={3} rating={4.9} reviewCount={7} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Hiển thị thêm' }))
    expect(await screen.findByText('Bình luận 7')).toBeInTheDocument()
    expect(screen.getAllByRole('article')).toHaveLength(7)
    expect(screen.queryByRole('button', { name: 'Hiển thị thêm' })).toBeNull()
    expect(spy.mock.calls.some(([u]) => String(u).includes('page=2'))).toBe(true)
  })

  it('shows the reply of the host under the review', async () => {
    mockApi({
      'GET /api/homestays/3/reviews': () =>
        json(200, { data: [{ ...review(1), hostReply: 'Cảm ơn bạn nhé' }], meta: { page: 1, limit: 6, total: 1, distribution: DIST } }),
    })
    renderWithProviders(<ReviewsSection homestayId={3} rating={5} reviewCount={1} />)
    expect(await screen.findByText('Chủ nhà trả lời')).toBeInTheDocument()
    expect(screen.getByText('Cảm ơn bạn nhé')).toBeInTheDocument()
  })

  it('no button when one page holds everything', async () => {
    mockReviews(3)
    renderWithProviders(<ReviewsSection homestayId={3} rating={5} reviewCount={3} />)
    expect(await screen.findByText('Bình luận 3')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hiển thị thêm' })).toBeNull()
  })

  it('without reviews: an invitation, no fetch', () => {
    const spy = mockReviews()
    renderWithProviders(<ReviewsSection homestayId={3} rating={null} reviewCount={0} />)
    expect(screen.getByText('Chưa có đánh giá — hãy là người đầu tiên sau khi ở.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hiển thị thêm' })).toBeNull()
    expect(spy).not.toHaveBeenCalled()
  })
})
