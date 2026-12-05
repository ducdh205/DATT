import { describe, expect, it } from 'vitest'
import { galleryImages } from './gallery'
import type { Room } from './types'

const room = (id: number, urls: string[]): Room => ({
  id,
  homestayId: 1,
  name: `Phòng ${id}`,
  roomType: 'double',
  capacity: 2,
  pricePerNight: 500000,
  description: '',
  status: 'active',
  images: urls.map((url, sortOrder) => ({ id: id * 10 + sortOrder, url, sortOrder })),
})

describe('galleryImages', () => {
  it('takes each room cover first, then the remaining photos room by room', () => {
    expect(galleryImages([room(1, ['a1', 'a2', 'a3']), room(2, ['b1', 'b2'])])).toEqual(['a1', 'b1', 'a2', 'a3', 'b2'])
  })

  it('follows sortOrder, not array order', () => {
    const r = room(1, [])
    r.images = [
      { id: 2, url: 'second', sortOrder: 1 },
      { id: 1, url: 'first', sortOrder: 0 },
    ]
    expect(galleryImages([r])).toEqual(['first', 'second'])
  })

  it('lists a shared photo only once', () => {
    expect(galleryImages([room(1, ['x', 'a2']), room(2, ['x', 'b2'])])).toEqual(['x', 'a2', 'b2'])
  })

  it('is empty when no room has photos', () => {
    expect(galleryImages([room(1, []), { ...room(2, []), images: undefined }])).toEqual([])
  })

  it('has no cap by default', () => {
    expect(galleryImages([room(1, ['a1', 'a2', 'a3']), room(2, ['b1', 'b2', 'b3']), room(3, ['c1', 'c2', 'c3'])])).toHaveLength(9)
  })

  it('stops at max', () => {
    expect(galleryImages([room(1, ['a1', 'a2']), room(2, ['b1'])], 2)).toEqual(['a1', 'b1'])
  })
})
