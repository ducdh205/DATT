import { AMENITY_LABELS } from './format'
import { SEARCH_PATH } from './routes'
import { stayProblem } from './stay'
import type { AmenityCode } from './types'

/** Bộ lọc tìm phòng. Nằm trên địa chỉ trang nên tải lại hay gửi link đều giữ nguyên. */
export type RoomFilters = {
  province?: string
  checkIn?: string
  checkOut?: string
  guests?: string
  minPrice?: string
  maxPrice?: string
  amenities?: AmenityCode[]
  sort?: string // 'price_asc' | 'price_desc', để trống là thứ tự mặc định
}

export function filtersToQuery(filters: RoomFilters): string {
  const query = new URLSearchParams()
  for (const [name, value] of Object.entries(filters)) {
    const text = Array.isArray(value) ? value.join(',') : value
    if (text) query.set(name, text)
  }
  return query.toString()
}

export function readFilters(params: URLSearchParams): RoomFilters {
  const get = (name: string) => params.get(name) ?? undefined
  return {
    province: get('province'),
    checkIn: get('checkIn'),
    checkOut: get('checkOut'),
    guests: get('guests'),
    minPrice: get('minPrice'),
    maxPrice: get('maxPrice'),
    sort: get('sort'),
    amenities: (get('amenities')?.split(',').filter(Boolean) ?? []) as AmenityCode[],
  }
}

const wholeNumber = (text?: string) => (text && /^\d+$/.test(text) ? text : undefined)

/**
 * Bỏ những giá trị mà API sẽ từ chối, để link cũ hoặc link sửa tay vẫn hiện được phòng.
 * `notice` nói vì sao ngày bị bỏ, ví dụ ngày trong link đã qua.
 */
export function usableFilters(raw: RoomFilters): { filters: RoomFilters; notice: string | null } {
  const notice = stayProblem(raw.checkIn, raw.checkOut)
  const guests = Number(wholeNumber(raw.guests))
  const filters: RoomFilters = {
    ...raw,
    guests: guests >= 1 && guests <= 50 ? raw.guests : undefined,
    minPrice: wholeNumber(raw.minPrice),
    maxPrice: wholeNumber(raw.maxPrice),
    amenities: raw.amenities?.filter((code) => code in AMENITY_LABELS),
    sort: raw.sort === 'price_asc' || raw.sort === 'price_desc' ? raw.sort : undefined,
  }
  if (notice) {
    filters.checkIn = undefined
    filters.checkOut = undefined
  }
  return { filters, notice }
}

/** Link tới trang tìm phòng với bộ lọc này. */
export function searchHref(filters: RoomFilters): string {
  const query = filtersToQuery(filters)
  return query ? `${SEARCH_PATH}?${query}` : SEARCH_PATH
}
