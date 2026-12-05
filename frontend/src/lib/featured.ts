import type { RoomSearchItem } from './types'

const byBest = (a: RoomSearchItem, b: RoomSearchItem) =>
  (b.rating ?? -1) - (a.rating ?? -1) || (b.reviewCount ?? 0) - (a.reviewCount ?? 0) || a.id - b.id

/** The home page's "Được yêu thích": best-rated first, one room per homestay, at most `n`. */
export function pickFeatured(rooms: RoomSearchItem[], n = 6): RoomSearchItem[] {
  const seen = new Set<number>()
  const out: RoomSearchItem[] = []
  for (const r of [...rooms].sort(byBest)) {
    if (seen.has(r.homestay.id)) continue
    seen.add(r.homestay.id)
    out.push(r)
    if (out.length === n) break
  }
  return out
}
