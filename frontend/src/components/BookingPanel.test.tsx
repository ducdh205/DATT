import { fireEvent, screen } from '@testing-library/react'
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

// 2027-12-17 is a Friday: both nights use the weekend price.
const availability = { available: true, nights: 2, totalPrice: 1800000 }

function renderPanel(role: 'guest' | 'host' | null, extra: Record<string, unknown> = {}) {
  if (role) localStorage.setItem('token', 'tok')
  mockApi({
    'GET /api/auth/me': { id: 11, name: 'Hà', email: 'g@x.vn', role },
    'GET /api/rooms/7/availability': availability,
    ...extra,
  })
  renderWithProviders(<BookingPanel room={room} homestay={homestay} initialCheckIn="2027-12-17" initialCheckOut="2027-12-19" />)
}

describe('BookingPanel', () => {
  it('a logged-out visitor sees availability, total, policy and a login link that keeps the dates', async () => {
    renderPanel(null)
    expect(await screen.findByText('Còn phòng những ngày này')).toBeInTheDocument()
    expect(screen.getByText('Tổng · 2 đêm')).toBeInTheDocument()
    expect(screen.getAllByText('1.800.000đ').length).toBeGreaterThan(0)
    expect(screen.queryByText(/650\.000đ ×/)).toBeNull()
    expect(screen.getByText('900.000đ × 2 đêm cuối tuần')).toBeInTheDocument()
    expect(screen.getByText('Vừa phải — hủy miễn phí trước 5 ngày')).toBeInTheDocument()
    expect(screen.getByText('Nhận 14:00 · Trả 11:00')).toBeInTheDocument()
    const login = screen.getByRole('link', { name: 'Đăng nhập để đặt' })
    expect(decodeURIComponent(login.getAttribute('href')!.split('next=')[1])).toBe('/homestays/3?checkIn=2027-12-17&checkOut=2027-12-19&guests=2#room-7')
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

  it('explains wrong input in Vietnamese and blocks the booking', async () => {
    renderPanel('guest')
    const book = await screen.findByRole('button', { name: 'Đặt phòng' })
    fireEvent.change(screen.getByLabelText('Số khách'), { target: { value: '9' } })
    expect(screen.getByText('Phòng này tối đa 4 khách.')).toBeInTheDocument()
    expect(book).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Số khách'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Nhận phòng'), { target: { value: '2020-01-01' } })
    expect(screen.getByText('Ngày nhận phòng đã qua.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Nhận phòng'), { target: { value: '2027-11-01' } })
    expect(screen.getByText('Tối đa 30 đêm mỗi lần đặt.')).toBeInTheDocument()
    expect(book).toBeDisabled()
  })

  it('a host sees the price but cannot book', async () => {
    renderPanel('host')
    expect(await screen.findByText('Chỉ tài khoản khách mới đặt phòng được.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Đặt phòng' })).toBeDisabled()
    expect(screen.getByText('650.000đ')).toBeInTheDocument()
  })
})
