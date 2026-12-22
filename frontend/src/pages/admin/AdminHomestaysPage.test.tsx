import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { json, mockApi, renderWithProviders } from '../../test/render'
import AdminHomestaysPage from './AdminHomestaysPage'

const host = { id: 5, name: 'Chủ Sơn', email: 'son@x.vn', status: 'active' }
const hs = (id: number, name: string, state: string, extra: object = {}) => ({
  id, name, province: 'Đà Lạt', host, roomCount: 2, state, adminHiddenAt: null, adminHiddenReason: null,
  rating: 4.5, reviewCount: 3, createdAt: '2026-12-01T00:00:00.000Z', ...extra,
})
const rows = [
  hs(1, 'Mây', 'published'),
  hs(2, 'Gió', 'pending_review'),
  hs(3, 'Sương', 'admin_hidden', { adminHiddenAt: '2026-12-04T00:00:00.000Z', adminHiddenReason: 'Lừa đảo' }),
  hs(4, 'Cũ', 'deleted', { roomCount: 0 }),
]

let paths: string[]
let posts: { path: string; body: unknown }[]
beforeEach(() => {
  paths = []
  posts = []
  mockApi({
    'GET /api/admin/bookings': (path: string) => json(200, { data: [], meta: { page: 1, limit: 1, total: path.includes('stage=upcoming&homestayId=1') ? 4 : 0 } }),
    'GET /api/admin/homestays': (path: string) => {
      paths.push(path)
      return json(200, { data: rows, meta: { page: 1, limit: 20, total: 4 } })
    },
    'POST /api/admin/homestays': (path: string, init: RequestInit | undefined) => {
      posts.push({ path, body: init?.body ? JSON.parse(String(init.body)) : undefined })
      return json(200, { data: rows[0] })
    },
  })
})

const row = (name: string) => screen.getByRole('link', { name }).closest('tr')!

describe('AdminHomestaysPage', () => {
  it('labels each state and links the name to the detail page', async () => {
    renderWithProviders(<AdminHomestaysPage />)
    await screen.findByRole('link', { name: 'Mây' })
    expect(within(row('Mây')).getByText('Đang đăng')).toBeInTheDocument()
    expect(within(row('Gió')).getByText('Chờ duyệt')).toBeInTheDocument()
    expect(within(row('Sương')).getByText('Admin đã ẩn')).toBeInTheDocument()
    expect(within(row('Sương')).getByText('Lừa đảo')).toBeInTheDocument()
    expect(within(row('Cũ')).getByText('Chủ nhà đã xóa')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Mây' })).toHaveAttribute('href', '/homestays/1')
    expect(within(row('Cũ')).queryByRole('button')).toBeNull()
  })

  it('hides with a reason and unhides; filters go into the request', async () => {
    renderWithProviders(<AdminHomestaysPage />)
    await screen.findByRole('link', { name: 'Mây' })
    await userEvent.click(within(row('Mây')).getByRole('button', { name: 'Ẩn' }))
    expect(await screen.findByText('Còn 4 đơn sắp tới.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Xem các đơn' })).toHaveAttribute('href', '/admin/bookings?stage=upcoming&homestayId=1')
    await userEvent.click(screen.getByRole('button', { name: 'Ảnh sai sự thật' }))
    await userEvent.click(screen.getByRole('button', { name: 'Ẩn homestay' }))
    await waitFor(() => expect(posts[0]).toEqual({ path: '/api/admin/homestays/1/hide', body: { reason: 'Ảnh sai sự thật' } }))
    await userEvent.click(within(row('Sương')).getByRole('button', { name: 'Hiện lại' }))
    await waitFor(() => expect(posts[1].path).toBe('/api/admin/homestays/3/unhide'))
    await userEvent.selectOptions(screen.getByLabelText('Trạng thái'), 'admin_hidden')
    await userEvent.selectOptions(screen.getByLabelText('Tỉnh'), 'Sa Pa')
    await waitFor(() => {
      const last = paths[paths.length - 1]
      expect(last).toContain('state=admin_hidden')
      expect(last).toContain('province=Sa+Pa')
    })
  })
})
