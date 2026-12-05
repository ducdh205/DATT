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
    expect(screen.getByText('Mây Lưng Đồi · Đà Lạt · tối đa 4 khách')).toBeInTheDocument()
    expect(screen.getByTestId('rating-badge')).toHaveTextContent('4,8')
    expect(screen.queryByText(/đánh giá/)).toBeNull()
    expect(screen.queryByText(/Wi-Fi/)).toBeNull()
    expect(screen.getByText('850.000đ')).toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveAttribute('href', '/homestays/2#room-5')
  })

  it('says "Mới" for a room without reviews, never NaN or 0', () => {
    renderTile({ ...room, rating: null, reviewCount: 0, coverImage: null })
    expect(screen.getByTestId('rating-badge')).toHaveTextContent('Mới')
    expect(screen.queryByText(/NaN/)).toBeNull()
  })

  it('adds the stay total next to the nightly price when dates were given', () => {
    renderTile({ ...room, nights: 2, totalPrice: 1700000 })
    expect(screen.getByText('850.000đ')).toBeInTheDocument()
    expect(screen.getByText('· tổng 1.700.000đ')).toBeInTheDocument()
  })
})
