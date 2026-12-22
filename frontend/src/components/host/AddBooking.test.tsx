import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { json, mockApi, renderWithProviders } from '../../test/render'
import AddBooking from './AddBooking'

const homestay = { id: 3, name: 'Mây Núi' }
const rooms = [
  { id: 1, name: 'Phòng A', capacity: 2, homestay },
  { id: 2, name: 'Phòng B', capacity: 4, homestay },
]

function setup(routes: object = {}) {
  localStorage.setItem('token', 'tok')
  const done = vi.fn()
  const api = mockApi({
    'GET /api/auth/me': { id: 2, name: 'Sơn', email: 'h@x.vn', role: 'host' },
    'GET /api/host/rooms': rooms,
    'GET /api/rooms/': { available: true, closedByHost: false, nights: 1, totalPrice: 500000 },
    ...routes,
  })
  renderWithProviders(<AddBooking homestayId="3" onDone={done} />)
  return { done, api }
}

const openForm = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Thêm đơn' }))
  const dialog = await screen.findByRole('dialog', { name: 'Thêm đơn khách gọi điện' })
  await within(dialog).findByLabelText('Phòng')
  return within(dialog)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-05T10:00:00+07:00'))
})
afterEach(() => vi.useRealTimers())

describe('AddBooking', () => {
  it('saves the booking of a guest who called, with the price agreed on the phone', async () => {
    const sent: unknown[] = []
    const { done } = setup({
      'POST /api/host/bookings': (_path: string, init: RequestInit) => {
        sent.push(JSON.parse(String(init.body)))
        return json(201, { data: { id: 9, code: 'HSPHONE1' } })
      },
    })
    const form = await openForm()
    await userEvent.type(form.getByLabelText('Tên khách'), 'Cô Hạnh')
    await userEvent.type(form.getByLabelText(/Số điện thoại/), '0912345678')
    await userEvent.selectOptions(form.getByLabelText('Phòng'), 'Phòng B')
    fireEvent.change(form.getByLabelText('Nhận phòng'), { target: { value: '2026-12-10' } })
    fireEvent.change(form.getByLabelText('Trả phòng'), { target: { value: '2026-12-12' } })
    await userEvent.selectOptions(form.getByLabelText('Số khách'), '3 khách')
    expect(await form.findByText(/Giá phòng 500.000đ/)).toBeInTheDocument()
    await userEvent.type(form.getByLabelText(/Tổng tiền/), '850000')
    await userEvent.click(form.getByRole('button', { name: 'Lưu đơn' }))
    await waitFor(() => expect(done).toHaveBeenCalledWith('Đã thêm đơn HSPHONE1 của Cô Hạnh.'))
    expect(sent).toEqual([
      { roomId: 2, checkIn: '2026-12-10', checkOut: '2026-12-12', numGuests: 3, guestName: 'Cô Hạnh', guestPhone: '0912345678', note: '', totalPrice: 850000 },
    ])
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('leaves the price out when the host keeps the room price', async () => {
    const sent: object[] = []
    setup({
      'POST /api/host/bookings': (_path: string, init: RequestInit) => {
        sent.push(JSON.parse(String(init.body)))
        return json(201, { data: { id: 9, code: 'HSPHONE1' } })
      },
    })
    const form = await openForm()
    await userEvent.type(form.getByLabelText('Tên khách'), 'Cô Hạnh')
    await userEvent.click(form.getByRole('button', { name: 'Lưu đơn' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).not.toHaveProperty('totalPrice')
  })

  it('says before saving that the nights are taken or closed', async () => {
    setup({
      'GET /api/rooms/1/': { available: false, closedByHost: false, nights: 1, totalPrice: 1 },
      'GET /api/rooms/2/': { available: false, closedByHost: true, nights: 1, totalPrice: 1 },
    })
    const form = await openForm()
    expect(await form.findByText(/đã có đơn trong khoảng ngày này/)).toBeInTheDocument()
    expect(form.getByRole('button', { name: 'Lưu đơn' })).toBeDisabled()
    await userEvent.selectOptions(form.getByLabelText('Phòng'), 'Phòng B')
    expect(await form.findByText(/Bạn đã chặn những ngày này/)).toBeInTheDocument()
  })

  it('without an open room it says so', async () => {
    setup({ 'GET /api/host/rooms': [] })
    await userEvent.click(screen.getByRole('button', { name: 'Thêm đơn' }))
    expect(await screen.findByText(/Chưa có phòng nào đang nhận khách/)).toBeInTheDocument()
  })
})
