import type { AmenityCode } from './types'
import { SEARCH_PATH } from './routes'

/** Room search filters; they live in the URL query string so a search can be shared or reloaded. */
export type RoomFilters = {
  province?: string
  checkIn?: string
  checkOut?: string
  guests?: string
  minPrice?: string
  maxPrice?: string
  amenities?: AmenityCode[]
  sort?: string // 'price_asc' | 'price_desc'; empty = default order
}

export function filtersToQuery(f: RoomFilters): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(f)) {
    if (Array.isArray(v)) {
      if (v.length) q.set(k, v.join(','))
    } else if (v) q.set(k, v)
  }
  return q.toString()
}

export function readFilters(p: URLSearchParams): RoomFilters {
  const get = (k: string) => p.get(k) ?? undefined
  return {
    province: get('province'),
    checkIn: get('checkIn'),
    checkOut: get('checkOut'),
    guests: get('guests'),
    minPrice: get('minPrice'),
    maxPrice: get('maxPrice'),
    sort: get('sort'),
    amenities: (p.get('amenities')?.split(',').filter(Boolean) ?? []) as AmenityCode[],
  }
}

/** Link to the search page with these filters (no query string when there are none). */
export function searchHref(f: RoomFilters): string {
  const q = filtersToQuery(f)
  return q ? `${SEARCH_PATH}?${q}` : SEARCH_PATH
}
