import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../test/render'
import type { HostCalendar } from '../../lib/types'
import { occupancy } from './calendarRooms'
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
      blocks: [],
    },
    { id: 2, name: 'Phòng Tạm Ngưng', status: 'inactive', homestay: { id: 3, name: 'Mây Núi' }, bookings: [], blocks: [] },
  ],
}

describe('RoomCalendar', () => {
  it('draws a stay that began before the window as a bar from the first day to check-out', () => {
    renderWithProviders(<RoomCalendar data={data} onOpenBlock={() => {}} />)
    const bar = screen.getByRole('link', { name: /HSAAAA01/ })
    expect(bar).toHaveAttribute('href', '/host/bookings?code=HSAAAA01')
    expect(bar.style.gridColumn).toBe('2 / span 1')
    expect(bar).toHaveAttribute('title', 'HSAAAA01 · Khách Hà · 03/12–06/12')
  })

  it('clips a stay that runs past the window at the last day', () => {
    renderWithProviders(<RoomCalendar data={data} onOpenBlock={() => {}} />)
    expect(screen.getByRole('link', { name: /HSAAAA02/ }).style.gridColumn).toBe('14 / span 2')
  })

  it('marks the side on which a stay goes on outside the window', () => {
    const inside = { ...data.rooms[0].bookings[0], id: 9, code: 'HSAAAA03', checkIn: '2026-12-08', checkOut: '2026-12-19' }
    renderWithProviders(<RoomCalendar data={{ days, rooms: [{ ...data.rooms[0], bookings: [...data.rooms[0].bookings, inside] }] }} onOpenBlock={() => {}} />)
    const bar = (code: RegExp) => screen.getByRole('link', { name: code })
    expect(bar(/HSAAAA01/)).toHaveAttribute('data-continues', 'before')
    expect(bar(/HSAAAA02/)).toHaveAttribute('data-continues', 'after')
    expect(bar(/HSAAAA03/)).not.toHaveAttribute('data-continues') // trả phòng ngay sau ngày cuối: kết thúc thật
  })

  it('shows homestay heading, day headers and inactive rooms', () => {
    renderWithProviders(<RoomCalendar data={data} onOpenBlock={() => {}} />)
    expect(screen.getByText('Mây Núi')).toBeInTheDocument()
    expect(screen.getByText('05/12')).toBeInTheDocument()
    expect(screen.getAllByText('T7')).toHaveLength(2) // 05/12 and 12/12 are Saturdays
    expect(screen.getAllByText('CN')).toHaveLength(2)
    expect(screen.getByText('Tạm ngưng')).toBeInTheDocument()
  })

  it('a booking in a paused room keeps its colour: the guest is still coming', () => {
    const paused = { ...data.rooms[1], bookings: [{ ...data.rooms[0].bookings[0], code: 'HSPAUSE1', status: 'confirmed' as const }] }
    renderWithProviders(<RoomCalendar data={{ days, rooms: [paused] }} onOpenBlock={() => {}} />)
    expect(screen.getByRole('link', { name: /HSPAUSE1/ }).closest('[class*=opacity-50]')).toBeNull()
  })

  it('folds homestays without guests and opens them on click', async () => {
    const quiet = { id: 9, name: 'Phòng Vắng', status: 'active' as const, homestay: { id: 4, name: 'Nhà Vắng' }, bookings: [], blocks: [] }
    renderWithProviders(<RoomCalendar data={{ days, rooms: [...data.rooms, quiet] }} onOpenBlock={() => {}} />)
    expect(screen.getByText('Phòng Đôi Lao Chải')).toBeInTheDocument()
    expect(screen.queryByText('Phòng Vắng')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Nhà Vắng' }))
    expect(screen.getByText('Phòng Vắng')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Thu gọn' }))
    expect(screen.queryByText('Phòng Đôi Lao Chải')).not.toBeInTheDocument()
  })

  it('occupancy counts taken nights of open rooms only', () => {
    // 05/12 plus 17 and 18/12 are taken: 3 of 14 nights; the paused room is left out
    expect(occupancy(data)).toBe(21)
  })

  it('occupancy leaves out the nights the host closed', () => {
    // 4 đêm bị chặn: còn 10 đêm nhận khách, 3 đêm có khách
    const closed = { ...data.rooms[0], blocks: [{ id: 1, from: '2026-12-08', to: '2026-12-11', reason: null }] }
    expect(occupancy({ days, rooms: [closed] })).toBe(30)
  })
})
