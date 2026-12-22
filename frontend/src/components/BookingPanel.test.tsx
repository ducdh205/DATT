import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { Homestay, Room } from '../lib/types'
import { json, mockApi, renderWithProviders } from '../test/render'
import BookingPanel from './BookingPanel'
import type { Stay } from './detail/stayUrl'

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

/** The page keeps the stay; here a small stand-in does. */
function Panel({ guests, dates = { checkIn: '2027-12-17', checkOut: '2027-12-19' } }: { guests?: number; dates?: Pick<Stay, 'checkIn' | 'checkOut'> }) {
  const [stay, setStay] = useState<Stay>({ ...dates, guests })
  return <BookingPanel room={room} homestay={homestay} stay={stay} onStayChange={setStay} />
}

function renderPanel(role: 'guest' | 'host' | null, extra: Record<string, unknown> = {}, guests?: number) {
  if (role) localStorage.setItem('token', 'tok')
  mockApi({
    'GET /api/auth/me': { id: 11, name: 'Hà', email: 'g@x.vn', role },
    'GET /api/rooms/7/availability': availability,
    ...extra,
  })
  renderWithProviders(<Panel guests={guests} />)
}

describe('BookingPanel', () => {
  it('a logged-out visitor sees availability, total, policy and a login link that keeps the dates', async () => {
    renderPanel(null)
    expect(await screen.findByText('Còn phòng những ngày này')).toBeInTheDocument()
    expect(screen.getByText('Tổng · 2 đêm')).toBeInTheDocument()
    expect(screen.queryByText('650.000đ')).toBeNull() // cả hai đêm là cuối tuần: không in to giá ngày thường
    expect(screen.getByText('900.000đ')).toBeInTheDocument()
    expect(screen.getAllByText('1.800.000đ').length).toBeGreaterThan(0)
    expect(screen.queryByText(/650\.000đ ×/)).toBeNull()
    expect(screen.getByText('900.000đ × 2 đêm cuối tuần')).toBeInTheDocument()
    expect(screen.getByText('11/12/2027')).toBeInTheDocument() // last free day: 5 days before check-in
    expect(screen.getByText('Nhận từ 14:00 · Trả trước 11:00')).toBeInTheDocument()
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
    expect(screen.getByText('Phòng Deluxe')).toBeInTheDocument()
    expect(screen.getByText('Chờ chủ nhà xác nhận')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveFocus()
  })

  it('two very quick clicks send one booking, and the second click does not follow the new link', async () => {
    let sent = 0
    renderPanel('guest', {
      'POST /api/bookings': () => {
        sent++
        return json(201, { data: { id: 1, code: 'HSABC123', status: 'pending' } })
      },
    })
    const book = await screen.findByRole('button', { name: 'Đặt phòng' })
    await screen.findByText('Còn phòng những ngày này')
    fireEvent.click(book)
    fireEvent.click(book)
    const link = await screen.findByRole('link', { name: 'Xem đơn của tôi' })
    expect(sent).toBe(1)
    expect(fireEvent.click(link)).toBe(false) // false: trang đã chặn cú bấm này
  })

  it('after a reload, says the dates are taken by the guest themselves', async () => {
    renderPanel('guest', { 'GET /api/rooms/7/availability': { ...availability, available: false, yourBookingCode: 'HSABC123' } })
    expect(await screen.findByText(/Bạn đã đặt phòng này/)).toHaveTextContent('HSABC123')
    expect(screen.queryByText(/đã có người đặt/)).toBeNull()
  })

  it('says the host closed these days, not that somebody booked them', async () => {
    renderPanel('guest', { 'GET /api/rooms/7/availability': { ...availability, available: false, closedByHost: true } })
    expect(await screen.findByText(/Chủ nhà không nhận khách những ngày này/)).toBeInTheDocument()
    expect(screen.queryByText(/đã có người đặt/)).toBeNull()
  })

  it('without dates it asks for them and never calls the server', async () => {
    localStorage.setItem('token', 'tok')
    const api = mockApi({ 'GET /api/auth/me': { id: 11, name: 'Hà', email: 'g@x.vn', role: 'guest' } })
    renderWithProviders(<Panel dates={{ checkIn: '', checkOut: '' }} />)
    expect(await screen.findByRole('button', { name: 'Chọn ngày để đặt' })).toBeDisabled()
    expect(api.mock.calls.some(([url]) => String(url).includes('availability'))).toBe(false)
  })

  it('explains wrong input in Vietnamese and blocks the booking', async () => {
    renderPanel('guest')
    const book = await screen.findByRole('button', { name: 'Đặt phòng' })
    fireEvent.change(screen.getByLabelText('Nhận phòng'), { target: { value: '2020-01-01' } })
    expect(screen.getByText('Ngày nhận phòng đã qua.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Nhận phòng'), { target: { value: '2027-11-01' } })
    expect(screen.getByText('Tối đa 30 đêm mỗi lần đặt.')).toBeInTheDocument()
    expect(book).toBeDisabled()
  })

  it('ignores a cleared date and moves check-out along with a later check-in', async () => {
    renderPanel('guest')
    await screen.findByRole('button', { name: 'Đặt phòng' })
    fireEvent.change(screen.getByLabelText('Nhận phòng'), { target: { value: '' } })
    fireEvent.blur(screen.getByLabelText('Nhận phòng'))
    expect(screen.getByLabelText('Nhận phòng')).toHaveValue('2027-12-17')
    fireEvent.change(screen.getByLabelText('Nhận phòng'), { target: { value: '2027-12-25' } })
    expect(screen.getByLabelText('Trả phòng')).toHaveValue('2027-12-27')
  })

  it('− and + stay between one guest and the room limit', async () => {
    renderPanel(null, {}, 3)
    await userEvent.click(screen.getByRole('button', { name: 'Thêm khách' }))
    expect(screen.getByText('4')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Thêm khách' })).toBeDisabled()
    for (let i = 0; i < 3; i++) await userEvent.click(screen.getByRole('button', { name: 'Bớt khách' }))
    expect(screen.getByRole('button', { name: 'Bớt khách' })).toBeDisabled()
  })

  it('a group too big for the room is told so, not silently cut down', async () => {
    renderPanel('guest', {}, 6)
    expect(await screen.findByText('Phòng này tối đa 4 khách.')).toBeInTheDocument()
    expect(screen.getByText('6')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Đặt phòng' })).toBeDisabled()
  })

  it('the owner gets a link to their rooms instead of a dead button', async () => {
    renderPanel('host', { 'GET /api/auth/me': { id: 1, name: 'Hà', email: 'h@x.vn', role: 'host' } })
    expect(await screen.findByRole('link', { name: 'Quản lý phòng của bạn' })).toHaveAttribute('href', '/host/rooms')
    expect(screen.queryByRole('button', { name: 'Đặt phòng' })).toBeNull()
  })

  it('a host sees the price but cannot book', async () => {
    renderPanel('host')
    expect(await screen.findByText('Chỉ tài khoản khách mới đặt phòng được.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Đặt phòng' })).toBeDisabled()
    expect(screen.getByText('900.000đ')).toBeInTheDocument()
  })
})
