import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../App'
import { json, mockApi, renderWithProviders } from '../test/render'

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

const review = { id: 1, rating: 5, comment: 'Rất thích view đồi', createdAt: '2026-12-01T00:00:00Z', roomName: 'Phòng 7', guestName: 'L. V. Tám' }

function renderDetail(rooms: unknown[] = homestay.rooms) {
  const spy = mockApi({
    'GET /api/homestays/3/reviews': () =>
      json(200, { data: [review], meta: { page: 1, limit: 6, total: 1, distribution: { '5': 1, '4': 0, '3': 0, '2': 0, '1': 0 } } }),
    'GET /api/homestays/3/similar': [],
    'GET /api/homestays/3': { ...homestay, rooms },
    'GET /api/rooms/': { available: true, nights: 1, totalPrice: 650000 },
    'POST /ai/chat': () => new Promise<Response>(() => {}),
  })
  renderWithProviders(<AppRoutes />, '/homestays/3#room-8')
  return spy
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

  it('shows the address with a map link and every section in order, rules laid open', async () => {
    renderDetail()
    expect(await screen.findByText('1 Hồ Tuyền Lâm, Phường 3, Đà Lạt')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Xem bản đồ/ }).getAttribute('href')).toContain('query=1%20H%E1%BB%93')
    const nav = screen.getByRole('navigation', { name: 'Mục trên trang' })
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual(['Phòng', 'Đánh giá', 'Tiện ích', 'Giới thiệu', 'Nhận–trả phòng', 'Chính sách'])
    const amenities = screen.getByRole('list', { name: 'Tiện ích' })
    expect(within(amenities).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Wi-Fi', 'Hồ bơi', 'Bữa sáng'])
    expect(screen.getByRole('button', { name: 'Xem thêm' })).toBeInTheDocument()
    expect(screen.getByText('Nhận phòng từ 14:00')).toBeVisible()
    expect(screen.getByText('Không hút thuốc trong phòng')).toBeVisible()
    expect(await screen.findByText('Rất thích view đồi')).toBeInTheDocument()
    expect(document.querySelector('details')).toBeNull()
  })

  it('opening another homestay starts at the top of the page', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    mockApi({
      'GET /api/homestays/3/reviews': () => json(200, { data: [], meta: { page: 1, limit: 6, total: 0, distribution: {} } }),
      'GET /api/homestays/3/similar': [],
      'GET /api/homestays/3': homestay,
      'GET /api/rooms/': { available: true, nights: 1, totalPrice: 650000 },
    })
    renderWithProviders(<AppRoutes />, '/homestays/3')
    await screen.findByRole('heading', { name: 'Mây Homestay' })
    expect(scrollTo).toHaveBeenCalledWith(0, 0)
  })

  it('the ask button opens Đức with a question about this homestay', async () => {
    const spy = renderDetail()
    await userEvent.click(await screen.findByRole('button', { name: 'Hỏi về chỗ này' }))
    await waitFor(() => {
      const chat = spy.mock.calls.find(([u, init]) => String(u).endsWith('/ai/chat') && init?.method === 'POST')
      expect(String(chat?.[1]?.body)).toContain('Mây Homestay')
    })
  })

  it("a room photo opens the lightbox with that room's photos", async () => {
    const withPhotos = {
      ...mkRoom(7, ['wifi']),
      images: [
        { id: 1, url: 'r7a', sortOrder: 0 },
        { id: 2, url: 'r7b', sortOrder: 1 },
      ],
    }
    renderDetail([withPhotos, mkRoom(8, [])])
    await userEvent.click(await screen.findByRole('button', { name: 'Xem ảnh phòng Phòng 7' }))
    expect(screen.getByRole('img', { name: 'Phòng 7, ảnh 1 / 2' })).toHaveAttribute('src', 'r7a')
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
