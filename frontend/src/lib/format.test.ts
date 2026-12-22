import { describe, expect, it } from 'vitest'
import { AMENITY_LABELS, PROVINCES, STATUS_LABELS, STATUS_TONES, addDays, formatDate, formatPeriod, formatRating, formatStay, formatTime, formatVnd, nightsBetween, ratingLabel } from './format'

describe('format', () => {
  it('formats ratings with one decimal and a comma', () => {
    expect(formatRating(4.5)).toBe('4,5')
    expect(formatRating(5)).toBe('5,0')
    expect(formatRating(4.25)).toBe('4,3')
  })

  it('names a rating in words', () => {
    expect(ratingLabel(4.5)).toBe('Tuyệt vời')
    expect(ratingLabel(4.49)).toBe('Rất tốt')
    expect(ratingLabel(4)).toBe('Rất tốt')
    expect(ratingLabel(3.5)).toBe('Tốt')
    expect(ratingLabel(3.4)).toBe('Khá')
  })

  it('formats VND with dot separators', () => {
    expect(formatVnd(1400000)).toBe('1.400.000đ')
    expect(formatVnd(0)).toBe('0đ')
    expect(formatVnd('650000')).toBe('650.000đ')
  })

  it('writes a stay with its year once, or twice over New Year', () => {
    expect(formatStay('2026-12-20', '2026-12-22')).toBe('20/12 → 22/12/2026')
    expect(formatStay('2026-12-30', '2027-01-02')).toBe('30/12/2026 → 02/01/2027')
  })

  it('writes a one-day period as one date', () => {
    expect(formatPeriod({ from: '2026-12-24', to: '2026-12-26' })).toBe('24/12–26/12')
    expect(formatPeriod({ from: '2026-12-24', to: '2026-12-24' })).toBe('24/12')
  })

  it('formats ISO dates as dd/mm/yyyy', () => {
    expect(formatDate('2026-12-20')).toBe('20/12/2026')
    expect(formatDate('2026-12-20T10:00:00.000Z')).toBe('20/12/2026')
  })

  it('has the 8 provinces and 12 amenity labels', () => {
    expect(PROVINCES).toHaveLength(8)
    expect(Object.keys(AMENITY_LABELS)).toHaveLength(12)
    expect(AMENITY_LABELS.pool).toBe('Hồ bơi')
  })

  it('date helpers', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(nightsBetween('2026-12-20', '2026-12-22')).toBe(2)
  })
})

describe('host stay labels', () => {
  it('labels checked_in as "Đang ở"', () => {
    expect(STATUS_LABELS.checked_in).toBe('Đang ở')
    expect(STATUS_TONES.checked_in).toBe('sky')
    expect(STATUS_TONES.completed).toBe('navy')
  })

  it('formatTime shows Vietnam clock time and date', () => {
    expect(formatTime('2026-12-05T07:30:00.000Z')).toBe('14:30 05/12')
  })
})
