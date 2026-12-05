import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AppRoutes } from '../App'
import { mockApi, renderWithProviders } from '../test/render'

const mkRoom = (id: number, amenities: string[]) => ({
  id,
  homestayId: 3,
  name: `Phòng ${id}`,
  roomType: 'double',
  capacity: 2,
  pricePerNight: 650000,
  description: `Mô tả phòng ${id}`,
  status: 'active',
  amenities,
  images: [],
})

const homestay = {
  id: 3,
  hostId: 1,
  name: 'Mây Homestay',
  province: 'Đà Lạt',
  district: 'Phường 3',
  address: '1 Hồ Tuyền Lâm',
  description: 'Nhà gỗ giữa đồi thông. '.repeat(14),
  houseRules: 'Không hút thuốc trong phòng',
  cancellationPolicy: 'moderate',
  status: 'active',
  rating: 4.8,
  reviewCount: 32,
  rooms: [mkRoom(7, ['wifi', 'pool']), mkRoom(8, ['breakfast'])],
}

function renderDetail() {
  mockApi({
    'GET /api/homestays/3': homestay,
    'GET /api/rooms/': { available: true, nights: 1, totalPrice: 650000 },
    'POST /ai/chat': () => new Promise<Response>(() => {}),
  })
  renderWithProviders(<AppRoutes />, '/homestays/3#room-8')
}

describe('HomestayDetailPage', () => {
  it('keeps the dates the visitor picked when they switch to another room', async () => {
    renderDetail()
    const checkIn = await screen.findByLabelText('Nhận phòng')
    fireEvent.change(checkIn, { target: { value: '2099-03-10' } })
    fireEvent.change(screen.getByLabelText('Trả phòng'), { target: { value: '2099-03-12' } })
    await userEvent.click(within(screen.getByTestId('room-7')).getByRole('button', { name: 'Chọn phòng này' }))
    expect(screen.getByLabelText('Nhận phòng')).toHaveValue('2099-03-10')
    expect(screen.getByLabelText('Trả phòng')).toHaveValue('2099-03-12')
  })

  it('shows the key amenities row, a clamped intro and a collapsed rules section', async () => {
    renderDetail()
    const row = await screen.findByRole('list', { name: 'Tiện ích chính' })
    expect(within(row).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Wi-Fi', 'Hồ bơi', 'Bữa sáng'])
    expect(screen.getByRole('button', { name: 'Xem thêm' })).toBeInTheDocument()
    expect(screen.getByText('Nội quy & chính sách').closest('details')).not.toHaveAttribute('open')
    expect(screen.getByText('1 Hồ Tuyền Lâm, Phường 3, Đà Lạt')).toBeInTheDocument()
  })

  it('room descriptions stay hidden until "Chi tiết"; the room from the link is preselected', async () => {
    renderDetail()
    const room8 = await screen.findByTestId('room-8')
    expect(within(room8).getByText('Đang chọn')).toBeInTheDocument()
    expect(within(room8).queryByText('Mô tả phòng 8')).toBeNull()
    await userEvent.click(within(room8).getByRole('button', { name: 'Chi tiết' }))
    expect(within(room8).getByText('Mô tả phòng 8')).toBeInTheDocument()
  })
})
