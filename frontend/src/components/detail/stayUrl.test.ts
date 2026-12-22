import { describe, expect, it } from 'vitest'
import { addDays, todayVn } from '../../lib/format'
import { readStay, stayQuery, withCheckIn } from './stayUrl'

const read = (q: string) => readStay(new URLSearchParams(q))

describe('stay', () => {
  it('reads the stay from the address; broken or missing values fall back instead of crashing', () => {
    expect(read('checkIn=2099-03-10&checkOut=2099-03-12&guests=3')).toEqual({ checkIn: '2099-03-10', checkOut: '2099-03-12', guests: 3 })
    const fallback = { checkIn: addDays(todayVn(), 7), checkOut: addDays(todayVn(), 8), guests: undefined }
    expect(read('')).toEqual(fallback)
    expect(read('checkIn=abc&checkOut=2099-13-45&guests=-2')).toEqual(fallback)
  })

  it('writes the same address it reads', () => {
    const q = '?checkIn=2099-03-10&checkOut=2099-03-12&guests=3'
    expect(stayQuery(read(q))).toBe(q)
  })

  it('moving check-in past check-out keeps the number of nights', () => {
    const stay = { checkIn: '2099-03-10', checkOut: '2099-03-13' }
    expect(withCheckIn(stay, '2099-03-20')).toMatchObject({ checkIn: '2099-03-20', checkOut: '2099-03-23' })
    expect(withCheckIn(stay, '2099-03-11')).toMatchObject({ checkIn: '2099-03-11', checkOut: '2099-03-13' })
    // typing a year passes through 0002, 0020...
    const typing = withCheckIn(stay, '0202-03-20')
    expect(withCheckIn(typing, '2099-03-20')).toMatchObject({ checkIn: '2099-03-20', checkOut: '2099-03-21' })
  })
})
