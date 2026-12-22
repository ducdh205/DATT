import { describe, expect, it } from 'vitest'
import { countdown, isLateCancel, lastFreeCancelDay, tabOf, weekday, type MyBooking } from './myBooking'

const booking = (over: Partial<MyBooking> = {}, cancellationPolicy = 'moderate') =>
  ({
    checkIn: '2026-12-20',
    checkOut: '2026-12-22',
    status: 'confirmed',
    room: { id: 1, name: 'P', homestay: { id: 1, name: 'H', province: 'Sa Pa', cancellationPolicy } },
    ...over,
  }) as MyBooking

describe('stay helpers', () => {
  it('counts down to the trip, then to the end of the stay', () => {
    expect(countdown(booking(), '2026-12-15')).toBe('Còn 5 ngày')
    expect(countdown(booking(), '2026-12-19')).toBe('Ngày mai')
    expect(countdown(booking(), '2026-12-20')).toBe('Hôm nay')
    expect(countdown(booking({ status: 'checked_in' }), '2026-12-20')).toBe('Còn 2 đêm')
    expect(countdown(booking({ status: 'checked_in' }), '2026-12-22')).toBe('Trả phòng hôm nay')
  })

  it('matches the backend free-cancellation window', () => {
    // moderate: free until 15/12 00:00, so the 14th is the last whole free day
    expect(lastFreeCancelDay(booking())).toBe('2026-12-14')
    expect(isLateCancel(booking(), '2026-12-14')).toBe(false)
    expect(isLateCancel(booking(), '2026-12-15')).toBe(true)
    expect(isLateCancel(booking({ status: 'pending' }), '2026-12-19')).toBe(false)
    expect(isLateCancel(booking({}, 'flexible'), '2026-12-18')).toBe(false)
  })

  it('files a stay the host never closed under "Đã ở"', () => {
    expect(tabOf(booking(), '2026-12-22')).toBe('upcoming')
    expect(tabOf(booking(), '2026-12-23')).toBe('done')
    expect(tabOf(booking({ status: 'rejected' }), '2026-12-01')).toBe('cancelled')
  })

  it('names the weekday', () => {
    expect(weekday('2026-12-20')).toBe('CN')
    expect(weekday('2026-12-23')).toBe('T4')
  })
})
