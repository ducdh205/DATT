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
  staleConfirmedCount: stale,
  freeTonight: 4,
  totalActiveRooms: 7,
})

function setup(stale = 0) {
  localStorage.setItem('token', 'tok')
  return mockApi({
    'GET /api/auth/me': { id: 2, name: 'Sơn', email: 'h@x.vn', role: 'host' },
    'GET /api/host/homestays': [{ id: 3, name: 'Mây Núi' }],
    'GET /api/host/overview': overview(stale),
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
    expect(screen.getByRole('button', { name: 'Đã nhận phòng' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Đã trả phòng' })).toHaveLength(2)
    expect(screen.getByRole('link', { name: /2 đơn chờ duyệt/ })).toHaveAttribute('href', '/host/bookings?status=pending')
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
