import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { json, mockApi, renderWithProviders } from '../../test/render'
import AdminBookingsPage from './AdminBookingsPage'

const bk = (id: number, code: string, status: string, extra: object = {}) => ({
  id,
  code,
  roomId: 9,
  guestId: 4,
  checkIn: '2026-12-20',
  checkOut: '2026-12-22',
  numGuests: 2,
  totalPrice: 1_200_000,
  status,
  note: null,
  statusReason: null,
  checkedInAt: null,
  checkedOutAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  guest: { id: 4, name: 'Khách Lan', email: 'lan@x.vn' },
  room: { id: 9, name: 'Phòng Thông', homestay: { id: 3, name: 'Mây', host: { id: 5, name: 'Sơn', status: 'active' } } },
  ...extra,
})
const rows = [bk(1, 'HSAAA111', 'confirmed', { note: 'Đến muộn' }), bk(2, 'HSBBB222', 'completed')]

let paths: string[]
let posts: { path: string; body: unknown }[]
let cancelResponse: Response | null
beforeEach(() => {
  paths = []
  posts = []
  cancelResponse = null
  mockApi({
    'GET /api/admin/bookings': (path: string) => {
      paths.push(path)
      return json(200, { data: rows, meta: { page: 1, limit: 20, total: 2 } })
    },
    'POST /api/admin/bookings': (path: string, init: RequestInit | undefined) => {
      posts.push({ path, body: init?.body ? JSON.parse(String(init.body)) : undefined })
      return cancelResponse ?? json(200, { data: rows[0] })
    },
  })
})
afterEach(() => vi.restoreAllMocks())

const row = (code: string) => screen.getByText(code).closest('tr')!

describe('AdminBookingsPage', () => {
  it('sends search, status, check-in range and the locked-host filter', async () => {
    renderWithProviders(<AdminBookingsPage />)
    await screen.findByText('HSAAA111')
    await userEvent.type(screen.getByPlaceholderText('Mã đơn hoặc email khách'), 'lan')
    await userEvent.selectOptions(screen.getByLabelText('Trạng thái'), 'confirmed')
    await userEvent.type(screen.getByLabelText('Nhận phòng từ'), '2026-12-01')
    await userEvent.type(screen.getByLabelText('đến'), '2026-12-31')
    await userEvent.click(screen.getByLabelText('Đơn sắp tới của chủ nhà bị khóa'))
    await waitFor(() => {
      const last = paths[paths.length - 1]
      for (const part of ['q=lan', 'status=confirmed', 'from=2026-12-01', 'to=2026-12-31', 'lockedHost=true']) expect(last).toContain(part)
    })
  })

  it('clicking a row shows its details', async () => {
    renderWithProviders(<AdminBookingsPage />)
    await userEvent.click(await screen.findByText('HSAAA111'))
    expect(screen.getByText(/Đến muộn/)).toBeInTheDocument()
  })

  it('cancel only on pending/confirmed, with a reason', async () => {
    renderWithProviders(<AdminBookingsPage />)
    await screen.findByText('HSAAA111')
    expect(within(row('HSBBB222')).queryByRole('button', { name: 'Hủy đơn' })).toBeNull()
    vi.spyOn(window, 'prompt').mockReturnValue('Lừa đảo')
    await userEvent.click(within(row('HSAAA111')).getByRole('button', { name: 'Hủy đơn' }))
    await waitFor(() => expect(posts[0]).toEqual({ path: '/api/admin/bookings/1/cancel', body: { reason: 'Lừa đảo' } }))
  })

  it('shows the backend message when the cancel is refused', async () => {
    cancelResponse = json(409, { error: { code: 'INVALID_STATUS', message: 'Không thể thực hiện với đơn ở trạng thái checked_in' } })
    renderWithProviders(<AdminBookingsPage />)
    await screen.findByText('HSAAA111')
    vi.spyOn(window, 'prompt').mockReturnValue('x')
    await userEvent.click(within(row('HSAAA111')).getByRole('button', { name: 'Hủy đơn' }))
    expect(await screen.findByText('Không thể thực hiện với đơn ở trạng thái checked_in')).toBeInTheDocument()
  })
})
