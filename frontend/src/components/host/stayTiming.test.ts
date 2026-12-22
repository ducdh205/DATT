import { describe, expect, it } from 'vitest'
import type { BookingStatus } from '../../lib/types'
import { stayTiming } from './stayTiming'

const label = (status: BookingStatus, checkIn: string, checkOut: string) => stayTiming({ status, checkIn, checkOut }, '2026-12-05')?.label

describe('stayTiming', () => {
  it('counts down to an open booking', () => {
    expect(label('confirmed', '2026-12-05', '2026-12-07')).toBe('Hôm nay')
    expect(label('pending', '2026-12-06', '2026-12-07')).toBe('Ngày mai')
    expect(label('confirmed', '2026-12-15', '2026-12-16')).toBe('Còn 10 ngày')
  })

  it('flags guests who are late to arrive or to leave', () => {
    expect(label('confirmed', '2026-12-04', '2026-12-06')).toBe('Chưa đến')
    expect(label('confirmed', '2026-12-03', '2026-12-05')).toBe('Quá ngày trả')
    expect(label('checked_in', '2026-12-03', '2026-12-05')).toBe('Trả hôm nay')
    expect(label('checked_in', '2026-12-02', '2026-12-04')).toBe('Quá ngày trả')
  })

  it('says nothing about closed bookings', () => {
    expect(label('completed', '2026-12-01', '2026-12-03')).toBeUndefined()
    expect(label('cancelled', '2026-12-10', '2026-12-12')).toBeUndefined()
  })
})
