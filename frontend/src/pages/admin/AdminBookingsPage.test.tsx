import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { json, mockApi, renderWithProviders } from '../../test/render'
import { todayVn } from '../../lib/format'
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
  guest: { id: 4, name: 'Khách Lan', email: 'lan@x.vn', phone: '0911222333' },
  room: { id: 9, name: 'Phòng Thông', homestay: { id: 3, name: 'Mây', host: { id: 5, name: 'Chủ Sơn', status: 'active' } } },
  ...extra,
})
const rows = [bk(1, 'HSAAA111', 'confirmed', { note: 'Đến muộn' }), bk(2, 'HSBBB222', 'completed')]

let paths: string[]
let posts: { path: string; body: unknown }[]
let cancelResponse: Response | null
let found: typeof rows
beforeEach(() => {
  paths = []
  posts = []
  cancelResponse = null
  found = rows
  mockApi({
    'GET /api/admin/bookings': (path: string) => {
      paths.push(path)
      return json(200, { data: found, meta: { page: 1, limit: 20, total: found.length } })
    },
    'POST /api/admin/bookings': (path: string, init: RequestInit | undefined) => {
      posts.push({ path, body: init?.body ? JSON.parse(String(init.body)) : undefined })
      return cancelResponse ?? json(200, { data: rows[0] })
    },
  })
})

async function cancelFirst(reason: string) {
  await userEvent.click(screen.getByText('HSAAA111'))
  await userEvent.click(screen.getByRole('button', { name: 'Hủy đơn' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Hủy đơn HSAAA111' }))
  await userEvent.type(dialog.getByLabelText('Lý do'), reason)
  await userEvent.click(dialog.getByRole('button', { name: 'Hủy đơn' }))
}

describe('AdminBookingsPage', () => {
  it('shows a booking the host entered for a guest without an account', async () => {
    found = [{ ...bk(5, 'HSPHONE1', 'confirmed'), guestId: null, guest: { id: null, name: 'Cô Hạnh', email: null, phone: '0912345678' } }] as unknown as typeof rows
    renderWithProviders(<AdminBookingsPage />)
    expect(await screen.findByText('Khách gọi điện, chủ nhà nhập đơn')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '0912345678' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Cô Hạnh' })).not.toBeInTheDocument()
  })

  it('sends search, status, check-in range and keeps them in the URL-driven inputs', async () => {
    renderWithProviders(<AdminBookingsPage />)
    await screen.findByText('HSAAA111')
    await userEvent.type(screen.getByPlaceholderText('Mã đơn, khách, homestay hoặc chủ nhà'), 'lan')
    await userEvent.selectOptions(screen.getByLabelText('Trạng thái'), 'confirmed')
    fireEvent.change(screen.getByLabelText('Nhận phòng từ'), { target: { value: '2026-12-01' } })
    fireEvent.change(screen.getByLabelText('đến'), { target: { value: '2026-12-31' } })
    await waitFor(() => {
      const last = paths[paths.length - 1]
      for (const part of ['q=lan', 'status=confirmed', 'from=2026-12-01', 'to=2026-12-31']) expect(last).toContain(part)
    })
  })

  it('a quick filter replaces the other filters; a second click removes it', async () => {
    renderWithProviders(<AdminBookingsPage />, '/admin/bookings?status=pending')
    await screen.findByText('HSAAA111')
    expect(screen.getByRole('button', { name: 'Chờ xác nhận' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Nhận phòng hôm nay' }))
    await waitFor(() => expect(paths[paths.length - 1]).toMatch(new RegExp(`limit=20&from=${todayVn()}&to=${todayVn()}$`)))
    await userEvent.click(screen.getByRole('button', { name: 'Chủ nhà bị khóa' }))
    await waitFor(() => expect(paths[paths.length - 1]).toMatch(/limit=20&lockedHost=true$/))
    await userEvent.click(screen.getByRole('button', { name: 'Chủ nhà bị khóa' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Xóa lọc' })).toBeNull())
  })

  it('filters by the day of booking, and by stage in place of a status', async () => {
    renderWithProviders(<AdminBookingsPage />, '/admin/bookings?status=pending')
    await screen.findByText('HSAAA111')
    await userEvent.selectOptions(screen.getByLabelText('Trạng thái'), 'Khách đã đến ở')
    await userEvent.selectOptions(screen.getByLabelText('Lọc theo ngày'), 'Ngày đặt')
    fireEvent.change(screen.getByLabelText('Đặt từ'), { target: { value: '2026-12-01' } })
    await waitFor(() => expect(paths[paths.length - 1]).toMatch(/limit=20&stage=stayed&dateBy=createdAt&from=2026-12-01$/))
  })

  it('says when only one homestay is shown, and can show all again', async () => {
    renderWithProviders(<AdminBookingsPage />, '/admin/bookings?stage=upcoming&homestayId=3')
    expect(await screen.findByText(/Chỉ hiện đơn của “Mây”/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Hiện mọi homestay' }))
    await waitFor(() => expect(paths[paths.length - 1]).toMatch(/limit=20&stage=upcoming$/))
  })

  it('warns about a reversed date range and swaps it', async () => {
    renderWithProviders(<AdminBookingsPage />, '/admin/bookings?from=2026-12-31&to=2026-12-01')
    expect(await screen.findByText(/Ngày bắt đầu đang sau ngày kết thúc/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Đổi lại' }))
    await waitFor(() => expect(paths[paths.length - 1]).toContain('from=2026-12-01&to=2026-12-31'))
    expect(screen.queryByText(/Ngày bắt đầu đang sau/)).toBeNull()
  })

  it('looking up a single booking opens its details', async () => {
    found = [rows[0]]
    renderWithProviders(<AdminBookingsPage />, '/admin/bookings?q=HSAAA111')
    expect(await screen.findByText('Đến muộn')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Chi tiết đơn HSAAA111' }))
    expect(screen.queryByText('Đến muộn')).toBeNull()
  })

  it('clicking a row shows its details', async () => {
    renderWithProviders(<AdminBookingsPage />)
    await userEvent.click(await screen.findByText('HSAAA111'))
    expect(screen.getByText(/Đến muộn/)).toBeInTheDocument()
  })

  it('cancel only on pending/confirmed, with a reason', async () => {
    renderWithProviders(<AdminBookingsPage />)
    await screen.findByText('HSAAA111')
    await userEvent.click(screen.getByText('HSBBB222'))
    expect(screen.getByText('Chủ Sơn')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hủy đơn' })).toBeNull()
    await cancelFirst('Lừa đảo')
    await waitFor(() => expect(posts[0]).toEqual({ path: '/api/admin/bookings/1/cancel', body: { reason: 'Lừa đảo' } }))
  })

  it('shows the backend message when the cancel is refused', async () => {
    cancelResponse = json(409, { error: { code: 'INVALID_STATUS', message: 'Không thể thực hiện với đơn ở trạng thái checked_in' } })
    renderWithProviders(<AdminBookingsPage />)
    await screen.findByText('HSAAA111')
    await cancelFirst('x')
    expect(await screen.findByText('Không thể thực hiện với đơn ở trạng thái checked_in')).toBeInTheDocument()
  })
})
