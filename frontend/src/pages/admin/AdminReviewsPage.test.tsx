import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { json, mockApi, renderWithProviders } from '../../test/render'
import AdminReviewsPage from './AdminReviewsPage'

const rv = (id: number, rating: number, comment: string, extra: object = {}) => ({
  id,
  rating,
  comment,
  createdAt: '2026-12-01T00:00:00.000Z',
  hiddenAt: null,
  hiddenReason: null,
  guest: { id: 4, name: 'Khách Lan', email: 'lan@x.vn' },
  homestay: { id: 3, name: 'Mây' },
  room: { id: 9, name: 'Phòng Thông' },
  ...extra,
})
const rows = [rv(1, 1, 'Spam quảng cáo'), rv(2, 2, 'Lời lẽ xúc phạm', { hiddenAt: '2026-12-04T00:00:00.000Z', hiddenReason: 'Vi phạm' })]

let paths: string[]
let posts: { path: string; body: unknown }[]
beforeEach(() => {
  paths = []
  posts = []
  mockApi({
    'GET /api/admin/reviews': (path: string) => {
      paths.push(path)
      return json(200, { data: rows, meta: { page: 1, limit: 20, total: 2 } })
    },
    'POST /api/admin/reviews': (path: string, init: RequestInit | undefined) => {
      posts.push({ path, body: init?.body ? JSON.parse(String(init.body)) : undefined })
      return json(200, { data: rows[0] })
    },
  })
})

const row = (text: string) => screen.getByText(text).closest('tr')!

describe('AdminReviewsPage', () => {
  it('sends the star and visibility filters', async () => {
    renderWithProviders(<AdminReviewsPage />)
    await screen.findByText('Spam quảng cáo')
    await userEvent.type(screen.getByLabelText('Tìm đánh giá'), 'lan')
    await userEvent.selectOptions(screen.getByLabelText('Số sao'), '1')
    await userEvent.selectOptions(screen.getByLabelText('Hiển thị'), 'hidden')
    await waitFor(() => {
      const last = paths[paths.length - 1]
      expect(last).toContain('q=lan')
      expect(last).toContain('rating=1')
      expect(last).toContain('visibility=hidden')
    })
  })

  it('a hidden review shows its reason and can be shown again; a visible one is hidden with a reason', async () => {
    renderWithProviders(<AdminReviewsPage />)
    await screen.findByText('Spam quảng cáo')
    expect(within(row('Lời lẽ xúc phạm')).getByText('Đã ẩn')).toBeInTheDocument()
    expect(within(row('Lời lẽ xúc phạm')).getByText('Vi phạm')).toBeInTheDocument()
    await userEvent.click(within(row('Spam quảng cáo')).getByRole('button', { name: 'Ẩn' }))
    await userEvent.type(screen.getByLabelText('Lý do'), 'Spam')
    await userEvent.click(screen.getByRole('button', { name: 'Ẩn đánh giá' }))
    await waitFor(() => expect(posts[0]).toEqual({ path: '/api/admin/reviews/1/hide', body: { reason: 'Spam' } }))
    await userEvent.click(within(row('Lời lẽ xúc phạm')).getByRole('button', { name: 'Hiện lại' }))
    await waitFor(() => expect(posts[1].path).toBe('/api/admin/reviews/2/unhide'))
  })
})
