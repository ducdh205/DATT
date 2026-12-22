import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { RoomSearchItem } from '../lib/types'
import RoomTile from './RoomTile'

const room: RoomSearchItem = {
  id: 5,
  name: 'Nhà gỗ đồi thông',
  roomType: 'double',
  capacity: 4,
  pricePerNight: 850000,
  amenities: ['wifi', 'mountain_view'],
  homestay: { id: 2, name: 'Mây Lưng Đồi', province: 'Đà Lạt' },
  coverImage: 'https://images.unsplash.com/photo-1-a',
  rating: 4.8,
  reviewCount: 12,
}

const renderTile = (r: RoomSearchItem) =>
  render(
    <MemoryRouter>
      <RoomTile room={r} href="/homestays/2#room-5" />
    </MemoryRouter>,
  )

describe('RoomTile', () => {
  it('shows room name, homestay line, rating badge and nightly price', () => {
    renderTile(room)
    expect(screen.getByRole('img', { name: 'Nhà gỗ đồi thông' })).toBeInTheDocument()
    expect(screen.getByText('Nhà gỗ đồi thông')).toBeInTheDocument()
    expect(screen.getByText('Mây Lưng Đồi')).toBeInTheDocument()
    expect(screen.getByText('Đà Lạt')).toBeInTheDocument()
    expect(screen.getByText('4 khách')).toBeInTheDocument()
    expect(screen.getByTestId('rating-badge')).toHaveTextContent('4,8(12)')
    expect(screen.queryByText(/đánh giá/)).toBeNull()
    expect(screen.queryByText(/Wi-Fi/)).toBeNull()
    expect(screen.getByText('850.000đ')).toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveAttribute('href', '/homestays/2#room-5')
  })

  it('shows up to 4 amenity icons, then how many more there are', () => {
    renderTile({ ...room, amenities: ['wifi', 'pool', 'bbq', 'parking', 'kitchen', 'balcony'] })
    const icons = screen.getByRole('img', { name: 'Tiện ích: Wi-Fi, Hồ bơi, Khu BBQ, Chỗ đậu xe, Bếp, Ban công' })
    expect(icons.querySelectorAll('svg')).toHaveLength(4)
    expect(icons).toHaveTextContent('+2')
  })

  it('says "Mới" for a room without reviews, never NaN or 0', () => {
    renderTile({ ...room, rating: null, reviewCount: 0, coverImage: null })
    expect(screen.getByTestId('rating-badge')).toHaveTextContent('Mới')
    expect(screen.queryByText(/NaN/)).toBeNull()
  })

  it('leads with the stay total when dates were given (weekend prices included)', () => {
    renderTile({ ...room, nights: 2, totalPrice: 1900000 })
    expect(screen.getByText('1.900.000đ')).toBeInTheDocument()
    expect(screen.getByText('/ 2 đêm')).toBeInTheDocument()
    expect(screen.queryByText('850.000đ')).toBeNull()
  })

  it('shows the district before the province when known', () => {
    renderTile({ ...room, homestay: { ...room.homestay, district: 'Xuân Trường' } })
    expect(screen.getByText('Xuân Trường, Đà Lạt')).toBeInTheDocument()
  })
})
