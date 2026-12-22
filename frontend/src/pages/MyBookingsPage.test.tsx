import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { json, mockApi, renderWithProviders } from '../test/render'
import MyBookingsPage from './MyBookingsPage'

const booking = {
  id: 31,
  code: 'HS7K2P9Q',
  roomId: 12,
  guestId: 11,
  checkIn: '2026-12-20',
  checkOut: '2026-12-22',
  numGuests: 2,
  totalPrice: 1400000,
  status: 'confirmed',
  createdAt: '2026-12-01T00:00:00.000Z',
  room: { id: 12, name: 'Deluxe Đồi Thông', homestay: { id: 3, name: 'Mây Lang Thang', province: 'Đà Lạt' } },
}

describe('MyBookingsPage', () => {
  it('shows each booking with its room photo, and offers a search when there are none', async () => {
    localStorage.setItem('token', 'tok')
    let list = [{ ...booking, room: { ...booking.room, coverImage: 'https://images.unsplash.com/photo-1-a' } }]
    mockApi({
      'GET /api/auth/me': { id: 11, name: 'Hà', email: 'g@x.vn', role: 'guest' },
      'GET /api/bookings/mine': () => json(200, { data: list, meta: { page: 1, limit: 20, total: list.length } }),
    })
    const { unmount } = renderWithProviders(<MyBookingsPage />)
    expect(await screen.findByRole('img', { name: 'Deluxe Đồi Thông' })).toHaveAttribute('src', 'https://images.unsplash.com/photo-1-a')
    unmount()
    list = []
    renderWithProviders(<MyBookingsPage />)
    expect(await screen.findByRole('link', { name: /Tìm homestay/ })).toHaveAttribute('href', '/')
  })

  it('shows a pending-approval badge when a late cancel returns 202', async () => {
    localStorage.setItem('token', 'tok')
    const cancel = { called: 0 }
    mockApi({
      'GET /api/auth/me': { id: 11, name: 'Hà', email: 'g@x.vn', role: 'guest' },
      'GET /api/bookings/mine': () => json(200, { data: [booking], meta: { page: 1, limit: 20, total: 1 } }),
      'POST /api/bookings/31/cancel': () => {
        cancel.called++
        return json(202, { data: { status: 'pending_approval', approvalRequest: { id: 5 } } })
      },
    })
    renderWithProviders(<MyBookingsPage />)
    expect(await screen.findByText('HS7K2P9Q')).toBeInTheDocument()
    expect(screen.getByText('1.400.000đ')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Hủy đơn' }))
    await userEvent.click(screen.getByRole('button', { name: 'Xác nhận hủy' }))
    expect(await screen.findByText('Chờ chủ nhà duyệt hủy')).toBeInTheDocument()
    expect(cancel.called).toBe(1)
  })

  it('marks the booking cancelled when the cancel is immediate', async () => {
    localStorage.setItem('token', 'tok')
    let cancelled = false
    mockApi({
      'GET /api/auth/me': { id: 11, name: 'Hà', email: 'g@x.vn', role: 'guest' },
      'GET /api/bookings/mine': () => json(200, { data: [{ ...booking, status: cancelled ? 'cancelled' : 'pending' }] }),
      'POST /api/bookings/31/cancel': () => {
        cancelled = true
        return json(200, { data: { status: 'cancelled', booking: { ...booking, status: 'cancelled' } } })
      },
    })
    renderWithProviders(<MyBookingsPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Hủy đơn' }))
    await userEvent.click(screen.getByRole('button', { name: 'Xác nhận hủy' }))
    expect(await screen.findByText('Đã hủy đơn HS7K2P9Q')).toBeInTheDocument()
    expect(within(screen.getByRole('article')).getByText('Đã hủy')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hủy đơn' })).not.toBeInTheDocument()
  })

  it('shows an in-house stay as "Đang ở" without a cancel button', async () => {
    localStorage.setItem('token', 'tok')
    const list = [{ ...booking, status: 'checked_in' }]
    mockApi({
      'GET /api/auth/me': { id: 11, name: 'Hà', email: 'g@x.vn', role: 'guest' },
      'GET /api/bookings/mine': () => json(200, { data: list, meta: { page: 1, limit: 20, total: 1 } }),
    })
    renderWithProviders(<MyBookingsPage />)
    expect(await screen.findByText('Đang ở')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Hủy đơn/ })).not.toBeInTheDocument()
  })

  it('filters by tab and lets the guest review a completed stay once', async () => {
    localStorage.setItem('token', 'tok')
    const sent: unknown[] = []
    const list = [
      { ...booking, id: 40, code: 'HSDONE01', status: 'completed', reviewRating: null },
      { ...booking, id: 41, code: 'HSDONE02', status: 'completed', reviewRating: 5 },
      booking,
    ]
    mockApi({
      'GET /api/auth/me': { id: 11, name: 'Hà', email: 'g@x.vn', role: 'guest' },
      'GET /api/bookings/mine': () => json(200, { data: list, meta: { page: 1, limit: 50, total: 3 } }),
      'POST /api/reviews': (_path: string, init?: RequestInit) => {
        sent.push(JSON.parse(String(init?.body)))
        return json(201, { data: { id: 1 } })
      },
    })
    renderWithProviders(<MyBookingsPage />)
    await userEvent.click(await screen.findByRole('tab', { name: /Đã ở/ }))
    expect(screen.queryByText('HS7K2P9Q')).toBeNull()
    expect(screen.getByText('5 · Đã đánh giá')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Viết đánh giá' }))
    await userEvent.click(screen.getByRole('radio', { name: '4 sao' }))
    await userEvent.type(screen.getByLabelText('Nhận xét'), 'Rất sạch')
    await userEvent.click(screen.getByRole('button', { name: 'Gửi đánh giá' }))
    expect(await screen.findByText('4 · Đã đánh giá')).toBeInTheDocument()
    expect(sent).toEqual([{ bookingId: 40, rating: 4, comment: 'Rất sạch' }])
    expect(screen.queryByRole('button', { name: 'Viết đánh giá' })).toBeNull()
  })
})
