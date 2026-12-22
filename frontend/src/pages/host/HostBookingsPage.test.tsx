import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { json, mockApi, renderWithProviders } from '../../test/render'
import HostBookingsPage from './HostBookingsPage'

const base = {
  id: 31,
  code: 'HS7K2P9Q',
  roomId: 12,
  guestId: 11,
  numGuests: 2,
  totalPrice: 1400000,
  createdAt: '2026-12-01T00:00:00.000Z',
  room: { id: 12, name: 'Deluxe Đồi Thông', homestay: { id: 3, name: 'Mây Lang Thang', province: 'Đà Lạt' } },
  guest: { id: 11, name: 'Khách Hà', phone: '0900000001' },
}

function setup(bookings: object[], extra: Record<string, unknown> = {}) {
  localStorage.setItem('token', 'tok')
  return mockApi({
    'GET /api/auth/me': { id: 2, name: 'Sơn', email: 'h@x.vn', role: 'host' },
    'GET /api/host/bookings': () => json(200, { data: bookings, meta: { page: 1, limit: 50, total: bookings.length } }),
    ...extra,
  })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-05T10:00:00+07:00'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('HostBookingsPage stay actions', () => {
  it('a confirmed stay starting today offers check-in and no-show', async () => {
    setup([{ ...base, status: 'confirmed', checkIn: '2026-12-05', checkOut: '2026-12-07' }])
    renderWithProviders(<HostBookingsPage />, '/host/bookings?status=')
    expect(await screen.findByRole('button', { name: 'Đã nhận phòng' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Khách không đến' })).toBeInTheDocument()
    expect(screen.getByText(/Khách Hà/)).toBeInTheDocument()
  })

  it('a confirmed stay starting tomorrow offers neither', async () => {
    setup([{ ...base, status: 'confirmed', checkIn: '2026-12-06', checkOut: '2026-12-07' }])
    renderWithProviders(<HostBookingsPage />, '/host/bookings?status=')
    expect(await screen.findByText('HS7K2P9Q')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Đã nhận phòng' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Khách không đến' })).not.toBeInTheDocument()
  })

  it('an in-house stay offers check-out and shows the check-in time', async () => {
    setup([{ ...base, status: 'checked_in', checkIn: '2026-12-04', checkOut: '2026-12-06', checkedInAt: '2026-12-04T07:30:00.000Z' }])
    renderWithProviders(<HostBookingsPage />, '/host/bookings?status=')
    expect(await screen.findByRole('button', { name: 'Đã trả phòng' })).toBeInTheDocument()
    expect(screen.getByText(/Nhận lúc 14:30 04\/12/)).toBeInTheDocument()
  })

  it('a confirmed stay already past check-out can still be completed', async () => {
    setup([{ ...base, status: 'confirmed', checkIn: '2026-12-02', checkOut: '2026-12-04' }])
    renderWithProviders(<HostBookingsPage />, '/host/bookings?status=')
    expect(await screen.findByRole('button', { name: 'Đã trả phòng' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Đã nhận phòng' })).not.toBeInTheDocument()
  })

  it('pressing "Đã nhận phòng" posts the check-in and refetches', async () => {
    let list = [{ ...base, status: 'confirmed', checkIn: '2026-12-05', checkOut: '2026-12-07' }]
    const spy = setup([], {
      'GET /api/host/bookings': () => json(200, { data: list, meta: { page: 1, limit: 50, total: 1 } }),
      'POST /api/bookings/31/check-in': () => {
        list = [{ ...list[0], status: 'checked_in' }]
        return json(200, { data: list[0] })
      },
    })
    renderWithProviders(<HostBookingsPage />, '/host/bookings?status=')
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(true)
    await userEvent.click(await screen.findByRole('button', { name: 'Đã nhận phòng' }))
    expect(ask).toHaveBeenCalledWith('Khách Hà đã nhận phòng?')
    expect(spy.mock.calls.some(([u, i]) => String(u).endsWith('/bookings/31/check-in') && i?.method === 'POST')).toBe(true)
    expect(await screen.findByRole('button', { name: 'Đã trả phòng' })).toBeInTheDocument()
  })

  it('a ?code= link shows that booking even when it is not among the first 50', async () => {
    setup([{ ...base, status: 'confirmed', checkIn: '2026-12-08', checkOut: '2026-12-09' }], {
      'GET /api/bookings/HSOTHER1': { ...base, id: 32, code: 'HSOTHER1', status: 'confirmed', checkIn: '2026-12-10', checkOut: '2026-12-11' },
    })
    renderWithProviders(<HostBookingsPage />, '/host/bookings?code=HSOTHER1')
    expect(await screen.findByText('HSOTHER1')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('HS7K2P9Q')).not.toBeInTheDocument())
  })
})
