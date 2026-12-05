import { describe, expect, it } from 'vitest'
import { pickFeatured } from './featured'
import type { RoomSearchItem } from './types'

const r = (id: number, hs: number, rating: number | null, reviewCount = 0) =>
  ({ id, homestay: { id: hs, name: `H${hs}`, province: 'Đà Lạt' }, rating, reviewCount }) as RoomSearchItem

describe('pickFeatured', () => {
  it('keeps the best room per homestay, best first, unrated last', () => {
    const out = pickFeatured([r(1, 1, 4.2), r(2, 1, 4.9), r(3, 2, null), r(4, 3, 4.9, 10), r(5, 4, 4.5)], 3)
    expect(out.map((x) => x.id)).toEqual([4, 2, 5])
  })

  it('returns fewer than n when there are few homestays', () => {
    expect(pickFeatured([r(1, 1, 4), r(2, 1, 5)]).map((x) => x.id)).toEqual([2])
  })
})
