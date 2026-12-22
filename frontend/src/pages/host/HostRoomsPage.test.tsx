import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { json, mockApi, renderWithProviders } from '../../test/render'
import HostRoomsPage from './HostRoomsPage'

const room = (id: number, name: string, extra: object = {}) => ({
  id,
  homestayId: 3,
  name,
  roomType: 'double',
  capacity: 2,
  pricePerNight: 1000000,
  description: 'x',
  status: 'active',
  amenities: [],
  images: [],
  homestay: { id: 3, name: 'Mây Núi' },
  coverImage: null,
  ...extra,
})

const homestay = { id: 3, hostId: 2, name: 'Mây Núi', province: 'Sa Pa', address: '37 Cầu Mây', status: 'published', checkInTime: '14:00', checkOutTime: '12:00' }

function setup(extra: Record<string, unknown> = {}) {
  localStorage.setItem('token', 'tok')
  return mockApi({
    'GET /api/auth/me': { id: 2, name: 'Sơn', email: 'h@x.vn', role: 'host' },
    'GET /api/host/homestays': [homestay],
    'GET /api/host/rooms': () =>
      json(200, {
        data: [room(1, 'Phòng Đôi Ban Công', { coverImage: '/uploads/rooms/1/a.png' }), room(2, 'Phòng Đơn', { status: 'inactive' })],
        meta: { summary: { total: 3, active: 2, inactive: 1 } },
      }),
    ...extra,
  })
}

const calledWith = (spy: ReturnType<typeof setup>, method: string, part: string) =>
  spy.mock.calls.some(([u, i]) => String(u).includes(part) && (i?.method ?? 'GET').toUpperCase() === method)

describe('HostRoomsPage', () => {
  it('shows the counts on the tabs and the rooms with covers', async () => {
    setup()
    renderWithProviders(<HostRoomsPage />, '/host/rooms')
    expect(await screen.findByText('Phòng Đôi Ban Công')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tất cả phòng 3' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Đang mở 2' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tạm ngưng 1' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Phòng Đôi Ban Công' })).toHaveAttribute('src', '/uploads/rooms/1/a.png')
    expect(screen.getAllByRole('link', { name: 'Sửa' })[0]).toHaveAttribute('href', '/host/rooms/1')
  })

  it('the homestay tab offers create, edit, and shows why one was rejected', async () => {
    setup({ 'GET /api/host/homestays': [homestay, { ...homestay, id: 4, name: 'Nhà Mới', status: 'rejected', rejectReason: 'Thiếu ảnh' }] })
    renderWithProviders(<HostRoomsPage />, '/host/rooms?view=homestays')
    expect(await screen.findByRole('link', { name: 'Thêm homestay' })).toHaveAttribute('href', '/host/homestays/new')
    expect(await screen.findByText('Bị từ chối')).toBeInTheDocument()
    expect(screen.getByText(/Thiếu ảnh/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sửa Mây Núi' })).toHaveAttribute('href', '/host/homestays/3')
    expect(screen.getByRole('link', { name: 'Sửa và gửi duyệt lại Nhà Mới' })).toHaveAttribute('href', '/host/homestays/4')
  })

  it('pauses an open room and reopens a paused one with the switch', async () => {
    const sent: unknown[] = []
    const patch = (_: string, init: RequestInit | undefined) => {
      sent.push(JSON.parse(String(init?.body)))
      return json(200, { data: room(1, 'x') })
    }
    setup({ 'PATCH /api/rooms/1': patch, 'PATCH /api/rooms/2': patch })
    renderWithProviders(<HostRoomsPage />, '/host/rooms')
    const open = await screen.findByRole('switch', { name: 'Nhận khách: Phòng Đôi Ban Công' })
    expect(open).toBeChecked()
    await userEvent.click(open)
    const paused = screen.getByRole('switch', { name: 'Nhận khách: Phòng Đơn' })
    expect(paused).not.toBeChecked()
    await waitFor(() => expect(paused).toBeEnabled())
    await userEvent.click(paused)
    await waitFor(() => expect(sent).toEqual([{ status: 'inactive' }, { status: 'active' }]))
  })

  it('searches by name after typing stops', async () => {
    const spy = setup()
    renderWithProviders(<HostRoomsPage />, '/host/rooms')
    await screen.findByText('Phòng Đôi Ban Công')
    await userEvent.type(screen.getByRole('searchbox', { name: 'Tìm phòng' }), 'Đôi')
    await waitFor(() => expect(calledWith(spy, 'GET', `q=${encodeURIComponent('Đôi')}`)).toBe(true))
  })

  it('sorts by price high to low', async () => {
    const spy = setup()
    renderWithProviders(<HostRoomsPage />, '/host/rooms')
    await screen.findByText('Phòng Đôi Ban Công')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sắp xếp' }), 'Giá cao → thấp')
    await waitFor(() => expect(calledWith(spy, 'GET', 'sort=price&order=desc')).toBe(true))
  })

  it('shows why a room cannot be deleted', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    setup({
      'DELETE /api/rooms/1': () => json(409, { error: { code: 'ROOM_HAS_FUTURE_BOOKINGS', message: 'Phòng còn 1 đơn đặt sắp tới, không thể xóa' } }),
    })
    renderWithProviders(<HostRoomsPage />, '/host/rooms')
    await screen.findByText('Phòng Đôi Ban Công')
    await userEvent.click(screen.getByRole('button', { name: 'Xóa Phòng Đôi Ban Công' }))
    expect(await screen.findByText('Phòng còn 1 đơn đặt sắp tới, không thể xóa')).toBeInTheDocument()
  })

  it("saves a homestay's check-in and check-out times", async () => {
    let current = homestay
    const spy = setup({
      'GET /api/host/homestays': () => json(200, { data: [current] }),
      'PATCH /api/homestays/3': () => {
        current = { ...homestay, checkInTime: '13:00', checkOutTime: '11:00' }
        return json(200, { data: current })
      },
    })
    renderWithProviders(<HostRoomsPage />, '/host/rooms')
    await userEvent.click(await screen.findByRole('button', { name: 'Homestay & giờ nhận trả 1' }))
    expect(screen.queryByRole('button', { name: 'Lưu' })).not.toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Nhận'), '13:00')
    await userEvent.selectOptions(screen.getByLabelText('Trả'), '11:00')
    await userEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    expect(await screen.findByText('Đã lưu')).toBeInTheDocument()
    const call = spy.mock.calls.find(([u, i]) => String(u).endsWith('/homestays/3') && i?.method === 'PATCH')
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ checkInTime: '13:00', checkOutTime: '11:00' })
  })
})

describe('HostRoomsPage admin-hidden homestay', () => {
  it("shows the admin's reason on a homestay the admin hid", async () => {
    setup({ 'GET /api/host/homestays': [{ ...homestay, adminHiddenAt: '2026-12-05T00:00:00.000Z', adminHiddenReason: 'Ảnh sai sự thật' }] })
    renderWithProviders(<HostRoomsPage />, '/host/rooms?view=homestays')
    expect(await screen.findByText(/Lý do: Ảnh sai sự thật/)).toBeInTheDocument()
    expect(screen.getByText('Bị admin ẩn')).toBeInTheDocument()
    expect(screen.queryByText('Đang hiển thị')).toBeNull()
  })
})
