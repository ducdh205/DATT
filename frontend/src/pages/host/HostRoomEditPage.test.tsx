import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { json, mockApi, renderWithProviders } from '../../test/render'
import HostRoomEditPage from './HostRoomEditPage'

const room = {
  id: 5,
  homestayId: 3,
  name: 'Phòng Đôi Lao Chải',
  roomType: 'double',
  capacity: 2,
  pricePerNight: 1150000,
  description: 'Phòng đôi.',
  status: 'active',
  amenities: ['wifi'],
  images: [
    { id: 11, url: '/uploads/rooms/5/a.png', sortOrder: 0 },
    { id: 12, url: '/uploads/rooms/5/b.png', sortOrder: 1 },
  ],
}

function renderAt(path: string) {
  return renderWithProviders(
    <Routes>
      <Route path="/host/rooms/new" element={<HostRoomEditPage />} />
      <Route path="/host/rooms/:id" element={<HostRoomEditPage />} />
      <Route path="/host/rooms" element={<p>trang danh sách</p>} />
    </Routes>,
    path,
  )
}

afterEach(() => vi.restoreAllMocks())

describe('HostRoomEditPage', () => {
  it('does not open the form for a room of another host', async () => {
    localStorage.setItem('token', 'tok')
    mockApi({
      'GET /api/auth/me': { id: 2, name: 'Sơn', email: 'h@x.vn', role: 'host' },
      'GET /api/host/homestays': [{ id: 8, name: 'Nhà Khác' }],
      'GET /api/rooms/5': room,
    })
    renderAt('/host/rooms/5')
    expect(await screen.findByText('Không tìm thấy phòng này trong các homestay của bạn.')).toBeInTheDocument()
    expect(screen.queryByDisplayValue('Phòng Đôi Lao Chải')).not.toBeInTheDocument()
  })

  it('asks before leaving a form with unsaved changes', async () => {
    localStorage.setItem('token', 'tok')
    mockApi({
      'GET /api/auth/me': { id: 2, name: 'Sơn', email: 'h@x.vn', role: 'host' },
      'GET /api/host/homestays': [{ id: 3, name: 'Mây Núi' }],
      'GET /api/rooms/5': room,
    })
    renderAt('/host/rooms/5')
    const name = await screen.findByLabelText('Tên phòng')
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await userEvent.type(name, ' mới')
    await userEvent.click(screen.getByRole('link', { name: /Danh sách phòng/ }))
    expect(ask).toHaveBeenCalledTimes(1)
    expect(name).toHaveValue('Phòng Đôi Lao Chải mới')
    ask.mockReturnValue(true)
    await userEvent.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(await screen.findByText('trang danh sách')).toBeInTheDocument()
  })

  it('leaves without asking when nothing changed', async () => {
    localStorage.setItem('token', 'tok')
    mockApi({
      'GET /api/auth/me': { id: 2, name: 'Sơn', email: 'h@x.vn', role: 'host' },
      'GET /api/host/homestays': [{ id: 3, name: 'Mây Núi' }],
      'GET /api/rooms/5': room,
    })
    renderAt('/host/rooms/5')
    await screen.findByLabelText('Tên phòng')
    const ask = vi.spyOn(window, 'confirm')
    await userEvent.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(await screen.findByText('trang danh sách')).toBeInTheDocument()
    expect(ask).not.toHaveBeenCalled()
  })

  it('a new room needs a homestay: the field itself is required', async () => {
    localStorage.setItem('token', 'tok')
    mockApi({
      'GET /api/auth/me': { id: 2, name: 'Sơn', email: 'h@x.vn', role: 'host' },
      'GET /api/host/homestays': [{ id: 3, name: 'Mây Núi' }, { id: 4, name: 'Nhà Suối' }],
    })
    renderAt('/host/rooms/new')
    await screen.findByRole('option', { name: 'Nhà Suối' })
    expect(screen.getByLabelText('Homestay')).toBeInvalid()
    await userEvent.selectOptions(screen.getByLabelText('Homestay'), 'Nhà Suối')
    expect(screen.getByLabelText('Homestay')).toBeValid()
  })

  it('loads the room into the form with its photos', async () => {
    localStorage.setItem('token', 'tok')
    mockApi({
      'GET /api/auth/me': { id: 2, name: 'Sơn', email: 'h@x.vn', role: 'host' },
      'GET /api/host/homestays': [{ id: 3, name: 'Mây Núi' }],
      'GET /api/rooms/5': room,
    })
    renderAt('/host/rooms/5')
    expect(await screen.findByDisplayValue('Phòng Đôi Lao Chải')).toBeInTheDocument()
    expect(screen.getByText('Ảnh bìa')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Danh sách phòng/ })).toHaveAttribute('href', '/host/rooms')
  })

  it('creates a room, then opens its edit page to add photos', async () => {
    localStorage.setItem('token', 'tok')
    const spy = mockApi({
      'GET /api/auth/me': { id: 2, name: 'Sơn', email: 'h@x.vn', role: 'host' },
      'GET /api/host/homestays': [{ id: 3, name: 'Mây Núi' }],
      'POST /api/homestays/3/rooms': () => json(201, { data: { ...room, id: 9, images: [] } }),
      'GET /api/rooms/9': { ...room, id: 9, name: 'Phòng Mới', images: [] },
    })
    renderAt('/host/rooms/new?homestayId=3')
    await userEvent.type(await screen.findByLabelText('Tên phòng'), 'Phòng Mới')
    await userEvent.type(screen.getByLabelText('Giá / đêm (đ)'), '900000')
    await userEvent.type(screen.getByLabelText('Mô tả'), 'Phòng mới xinh.')
    await userEvent.click(screen.getByRole('button', { name: 'Thêm phòng' }))
    expect(await screen.findByText('Đã tạo phòng — giờ bạn có thể thêm ảnh.')).toBeInTheDocument()
    expect(await screen.findByDisplayValue('Phòng Mới')).toBeInTheDocument()
    expect(spy.mock.calls.some(([u, i]) => String(u).endsWith('/homestays/3/rooms') && i?.method === 'POST')).toBe(true)
  })
})
