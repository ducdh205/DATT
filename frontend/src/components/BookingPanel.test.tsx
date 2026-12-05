import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Homestay, Room } from '../lib/types'
import { json, mockApi, renderWithProviders } from '../test/render'
import BookingPanel from './BookingPanel'

const room: Room = {
  id: 7,
  homestayId: 3,
  name: 'Phòng Deluxe',
  roomType: 'double',
  capacity: 4,
  pricePerNight: 650000,
  weekendPrice: 900000,
  description: 'Mô tả',
  status: 'active',
}

const homestay: Homestay = {
  id: 3,
  hostId: 1,
  name: 'Mây Homestay',
  province: 'Đà Lạt',
  address: '1 Hồ Tuyền Lâm',
  description: '',
  houseRules: '',
  cancellationPolicy: 'moderate',
  checkInTime: '14:00',
  checkOutTime: '11:00',
  status: 'active',
  rating: 4.8,
  reviewCount: 32,
}

const availability = { available: true, nights: 2, totalPrice: 1500000 }

function renderPanel(role: 'guest' | 'host' | null, extra: Record<string, unknown> = {}) {
  if (role) localStorage.setItem('token', 'tok')
  mockApi({
    'GET /api/auth/me': { id: 11, name: 'Hà', email: 'g@x.vn', role },
    'GET /api/rooms/7/availability': availability,
    ...extra,
  })
  renderWithProviders(<BookingPanel room={room} homestay={homestay} initialCheckIn="2026-12-18" initialCheckOut="2026-12-20" />)
}

describe('BookingPanel', () => {
  it('a logged-out visitor sees availability, total, policy and a login link that keeps the dates', async () => {
    renderPanel(null)
    expect(await screen.findByText('Còn phòng những ngày này')).toBeInTheDocument()
    expect(screen.getByText('Tổng')).toBeInTheDocument()
    expect(screen.getAllByText('1.500.000đ').length).toBeGreaterThan(0)
    expect(screen.queryByText(/650\.000đ ×/)).toBeNull()
    expect(screen.getByText('Cuối tuần (T6, T7): 900.000đ/đêm')).toBeInTheDocument()
    expect(screen.getByText('Vừa phải — hủy miễn phí trước 5 ngày')).toBeInTheDocument()
    expect(screen.getByText('Nhận 14:00 · Trả 11:00')).toBeInTheDocument()
    const login = screen.getByRole('link', { name: 'Đăng nhập để đặt' })
    expect(decodeURIComponent(login.getAttribute('href')!.split('next=')[1])).toBe('/homestays/3?checkIn=2026-12-18&checkOut=2026-12-20#room-7')
  })

  it('a guest can book; the note box opens only on demand', async () => {
    renderPanel('guest', {
      'POST /api/bookings': () => json(201, { data: { id: 1, code: 'HSABC123', status: 'pending' } }),
    })
    const book = await screen.findByRole('button', { name: 'Đặt phòng' })
    expect(screen.queryByLabelText('Ghi chú cho chủ nhà')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Thêm ghi chú cho chủ nhà' }))
    expect(screen.getByLabelText('Ghi chú cho chủ nhà')).toBeInTheDocument()
    await screen.findByText('Còn phòng những ngày này')
    await userEvent.click(book)
    expect(await screen.findByText('HSABC123')).toBeInTheDocument()
  })

  it('a host sees the price but cannot book', async () => {
    renderPanel('host')
    expect(await screen.findByText('Chỉ tài khoản khách mới đặt phòng được.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Đặt phòng' })).toBeDisabled()
    expect(screen.getByText('650.000đ')).toBeInTheDocument()
  })
})
