import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../test/render'
import type { HostCalendar } from '../../lib/types'
import RoomCalendar from './RoomCalendar'

const days = Array.from({ length: 14 }, (_, i) => `2026-12-${String(5 + i).padStart(2, '0')}`)

const data: HostCalendar = {
  days,
  rooms: [
    {
      id: 1,
      name: 'Phòng Đôi Lao Chải',
      status: 'active',
      homestay: { id: 3, name: 'Mây Núi' },
      bookings: [
        { id: 7, code: 'HSAAAA01', status: 'checked_in', checkIn: '2026-12-03', checkOut: '2026-12-06', guestName: 'Khách Hà' },
        { id: 8, code: 'HSAAAA02', status: 'pending', checkIn: '2026-12-17', checkOut: '2026-12-21', guestName: 'Khách Lan' },
      ],
    },
    { id: 2, name: 'Phòng Tạm Ngưng', status: 'inactive', homestay: { id: 3, name: 'Mây Núi' }, bookings: [] },
  ],
}

describe('RoomCalendar', () => {
  it('draws a stay that began before the window as a bar from the first day to check-out', () => {
    renderWithProviders(<RoomCalendar data={data} />)
    const bar = screen.getByRole('link', { name: /HSAAAA01/ })
    expect(bar).toHaveAttribute('href', '/host/bookings?code=HSAAAA01')
    expect(bar.style.gridColumn).toBe('2 / span 1')
    expect(bar).toHaveAttribute('title', 'HSAAAA01 · Khách Hà · 03/12–06/12')
  })

  it('clips a stay that runs past the window at the last day', () => {
    renderWithProviders(<RoomCalendar data={data} />)
    expect(screen.getByRole('link', { name: /HSAAAA02/ }).style.gridColumn).toBe('14 / span 2')
  })

  it('shows homestay heading, day headers and inactive rooms', () => {
    renderWithProviders(<RoomCalendar data={data} />)
    expect(screen.getByText('Mây Núi')).toBeInTheDocument()
    expect(screen.getByText('05/12')).toBeInTheDocument()
    expect(screen.getAllByText('T7')).toHaveLength(2) // 05/12 and 12/12 are Saturdays
    expect(screen.getAllByText('CN')).toHaveLength(2)
    expect(screen.getByText('Tạm ngưng')).toBeInTheDocument()
  })
})
