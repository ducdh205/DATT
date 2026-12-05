import type { Room } from './types'

/** Photos for a homestay's gallery: every room's cover first (so each room shows), then the rest, no duplicates. */
export function galleryImages(rooms: Room[], max = Infinity): string[] {
  const sorted = rooms.map((r) => [...(r.images ?? [])].sort((a, b) => a.sortOrder - b.sortOrder).map((i) => i.url))
  const out: string[] = []
  const add = (url: string) => {
    if (!out.includes(url)) out.push(url)
  }
  sorted.forEach((urls) => urls[0] && add(urls[0]))
  sorted.forEach((urls) => urls.slice(1).forEach(add))
  return out.slice(0, max)
}
