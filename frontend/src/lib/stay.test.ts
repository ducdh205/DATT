import { describe, expect, it } from 'vitest'
import { checkOutFor, freeCancelUntil, nextWeekend, stayProblem, weekendNights } from './stay'

describe('stayProblem', () => {
  it('accepts no dates or a valid stay', () => {
    expect(stayProblem()).toBeNull()
    expect(stayProblem('2099-03-10', '2099-03-12')).toBeNull()
    expect(stayProblem('2099-01-01', '2099-01-31')).toBeNull() // đúng 30 đêm
  })

  it('explains half a stay, past dates, a wrong order, a stay too long and a broken date', () => {
    expect(stayProblem('2099-03-10')).toMatch('Chọn cả ngày')
    expect(stayProblem('2020-01-01', '2020-01-03')).toMatch('đã qua')
    expect(stayProblem('2099-03-10', '2099-03-10')).toMatch('phải sau')
    expect(stayProblem('2099-03-10', '2099-05-10')).toMatch('Tối đa 30 đêm')
    expect(stayProblem('abc', 'def')).not.toBeNull()
  })
})

describe('checkOutFor', () => {
  it('keeps a check-out that still works, otherwise takes the next day', () => {
    expect(checkOutFor('2099-03-10', '2099-03-14')).toBe('2099-03-14')
    expect(checkOutFor('2099-03-10')).toBe('2099-03-11')
    expect(checkOutFor('2099-03-31', '2099-03-14')).toBe('2099-04-01')
    expect(checkOutFor('', '2099-03-14')).toBe('2099-03-14')
  })
})

describe('nextWeekend', () => {
  it('goes from Friday to Sunday, or Saturday to Sunday when today is Saturday', () => {
    expect(nextWeekend('2026-12-22')).toEqual({ checkIn: '2026-12-25', checkOut: '2026-12-27' }) // Tuesday
    expect(nextWeekend('2026-12-25')).toEqual({ checkIn: '2026-12-25', checkOut: '2026-12-27' }) // Friday
    expect(nextWeekend('2026-12-26')).toEqual({ checkIn: '2026-12-26', checkOut: '2026-12-27' }) // Saturday
    expect(nextWeekend('2026-12-27')).toEqual({ checkIn: '2027-01-01', checkOut: '2027-01-03' }) // Sunday
  })
})

describe('weekendNights', () => {
  it('counts Friday and Saturday nights', () => {
    // 2027-02-04 is a Thursday
    expect(weekendNights('2027-02-04', '2027-02-08')).toBe(2)
  })
})

describe('freeCancelUntil', () => {
  it('ends the policy days before check-in, at midnight', () => {
    expect(freeCancelUntil('flexible', '2099-03-10')).toBe('2099-03-08')
    expect(freeCancelUntil('moderate', '2099-03-10')).toBe('2099-03-04')
    expect(freeCancelUntil(undefined, '2099-03-10')).toBeNull()
  })
})
