import { describe, expect, it } from 'vitest'
import { readStay, stayQuery, withCheckIn } from './stayUrl'

const read = (q: string) => readStay(new URLSearchParams(q))

describe('stay', () => {
  it('reads the stay from the address; broken or missing dates count as not chosen', () => {
    expect(read('checkIn=2099-03-10&checkOut=2099-03-12&guests=3')).toEqual({ checkIn: '2099-03-10', checkOut: '2099-03-12', guests: 3 })
    const notChosen = { checkIn: '', checkOut: '', guests: undefined }
    expect(read('')).toEqual(notChosen)
    expect(read('checkIn=abc&checkOut=2099-13-45&guests=-2')).toEqual(notChosen)
  })

  it('the first check-in picks one night', () => {
    expect(withCheckIn(read(''), '2099-03-10')).toMatchObject({ checkIn: '2099-03-10', checkOut: '2099-03-11' })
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
