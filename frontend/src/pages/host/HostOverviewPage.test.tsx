import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { json, mockApi, renderWithProviders } from '../../test/render'
import HostOverviewPage from './HostOverviewPage'

const room = { id: 12, name: 'Deluxe Đồi Thông', homestay: { id: 3, name: 'Mây Núi', province: 'Đà Lạt' } }
const bk = (id: number, code: string, guest: string, extra: object) => ({
  id,
  code,
  roomId: 12,
  guestId: 11,
  numGuests: 2,
  totalPrice: 1,
  createdAt: '2026-12-01T00:00:00.000Z',
  room,
  guest: { id: 11, name: guest, phone: '0900000001' },
  flags: { lateArrival: false, overdueCheckout: false },
  ...extra,
})

const overview = (stale: number) => ({
  date: '2026-12-05',
  arrivals: [bk(1, 'HSARR001', 'Khách Đến', { status: 'confirmed', checkIn: '2026-12-05', checkOut: '2026-12-07' })],
  inHouse: [bk(2, 'HSIN0001', 'Khách Ở', { status: 'checked_in', checkIn: '2026-12-04', checkOut: '2026-12-06' })],
  departures: [
    bk(3, 'HSOUT001', 'Khách Đi', { status: 'checked_in', checkIn: '2026-12-03', checkOut: '2026-12-05', flags: { lateArrival: false, overdueCheckout: true } }),
  ],
  pendingCount: 2,
  waitingRequestCount: 0,
  staleConfirmedCount: stale,
  freeTonight: 4,
  totalActiveRooms: 7,
})

function setup(stale = 0, more: object = {}, homestays: object[] = [{ id: 3, name: 'Mây Núi', status: 'published' }]) {
  localStorage.setItem('token', 'tok')
  return mockApi({
    'GET /api/auth/me': { id: 2, name: 'Sơn', email: 'h@x.vn', role: 'host' },
    'GET /api/host/homestays': homestays,
    'GET /api/host/overview': { ...overview(stale), ...more },
    'GET /api/host/calendar': (url: string) => {
      const from = new URL(url, 'http://x').searchParams.get('from')
      return json(200, { data: { days: [from], rooms: [] } })
    },
  })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-05T10:00:00+07:00'))
})
afterEach(() => vi.useRealTimers())

describe('HostOverviewPage', () => {
  it('shows arrivals, in-house, departures and pending with their actions', async () => {
    setup()
    renderWithProviders(<HostOverviewPage />, '/host')
    expect(await screen.findByText('Khách Đến')).toBeInTheDocument()
    expect(screen.getByText('Khách Ở')).toBeInTheDocument()
    expect(screen.getByText('Khách Đi')).toBeInTheDocument()
    expect(screen.getByText('Quá giờ trả')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Nhận phòng' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Trả phòng' })).toHaveLength(2)
    expect(screen.getByRole('link', { name: /2 đơn chờ xác nhận/ })).toHaveAttribute('href', '/host/bookings?status=pending')
    expect(screen.getByText('4/7')).toBeInTheDocument()
    expect(screen.getByText('phòng trống tối nay')).toBeInTheDocument()
  })

  it('warns about confirmed stays past check-out only when there are some', async () => {
    setup(0)
    const { unmount } = renderWithProviders(<HostOverviewPage />, '/host')
    await screen.findByText('Khách Đến')
    expect(screen.queryByText(/đã qua ngày trả phòng/)).not.toBeInTheDocument()
    unmount()
    setup(3)
    renderWithProviders(<HostOverviewPage />, '/host')
    expect(await screen.findByText(/3 đơn đã qua ngày trả phòng/)).toBeInTheDocument()
  })

  it('the links to the booking page keep the chosen homestay', async () => {
    setup(3)
    renderWithProviders(<HostOverviewPage />, '/host?homestayId=3')
    expect(await screen.findByRole('link', { name: /2 đơn chờ xác nhận/ })).toHaveAttribute('href', '/host/bookings?status=pending&homestayId=3')
    expect(screen.getByRole('link', { name: 'xem' })).toHaveAttribute('href', '/host/bookings?status=confirmed&homestayId=3')
  })

  it('points to the guest requests that wait for an answer', async () => {
    setup(0, { waitingRequestCount: 2 })
    renderWithProviders(<HostOverviewPage />, '/host')
    expect(await screen.findByRole('link', { name: '2 yêu cầu của khách chờ trả lời' })).toHaveAttribute('href', '/host/approvals')
  })

  it('a new host without a homestay is led to create one', async () => {
    setup(0, {}, [])
    renderWithProviders(<HostOverviewPage />, '/host')
    expect(await screen.findByRole('link', { name: 'Thêm homestay' })).toHaveAttribute('href', '/host/homestays/new')
  })

  it('a host whose first homestay waits for review sees the next steps, not a board of zeros', async () => {
    setup(0, {}, [{ id: 3, name: 'Nhà Mới', status: 'pending_review', rooms: [{ id: 1, name: 'P1', images: [] }] }])
    renderWithProviders(<HostOverviewPage />, '/host')
    expect(await screen.findByText('Còn vài bước để “Nhà Mới” đón khách')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Thêm ảnh' })).toHaveAttribute('href', '/host/rooms?homestayId=3')
    expect(screen.queryByRole('link', { name: 'Thêm phòng' })).not.toBeInTheDocument()
    expect(screen.queryByText('phòng trống tối nay')).not.toBeInTheDocument()
  })

  it('tells the host what the admin decided', async () => {
    setup(0, {}, [
      { id: 3, name: 'Nhà Mới', status: 'published', approvedAt: '2026-12-04T03:00:00.000Z' },
      { id: 4, name: 'Nhà Cũ', status: 'published', approvedAt: '2026-10-04T03:00:00.000Z' },
      { id: 5, name: 'Nhà Thiếu', status: 'rejected', rejectReason: 'Thiếu ảnh' },
    ])
    renderWithProviders(<HostOverviewPage />, '/host')
    expect(await screen.findByText(/“Nhà Mới” đã được duyệt/)).toBeInTheDocument()
    expect(screen.queryByText(/“Nhà Cũ” đã được duyệt/)).not.toBeInTheDocument()
    expect(screen.getByText(/“Nhà Thiếu” chưa được duyệt. Lý do: Thiếu ảnh/)).toBeInTheDocument()
  })

  it('moves the calendar 14 days forward with ›', async () => {
    const spy = setup()
    renderWithProviders(<HostOverviewPage />, '/host')
    await screen.findByText('Khách Đến')
    await userEvent.click(screen.getByRole('button', { name: '14 ngày sau' }))
    await waitFor(() =>
      expect(spy.mock.calls.some(([u]) => String(u).includes('/host/calendar') && String(u).includes('from=2026-12-19'))).toBe(true),
    )
  })
})
