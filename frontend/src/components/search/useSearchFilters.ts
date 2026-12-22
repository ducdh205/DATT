import { useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { filtersToQuery, readFilters, usableFilters, type RoomFilters } from '../../lib/filters'
import type { AmenityCode } from '../../lib/types'

/** Đọc và thay đổi bộ lọc trên địa chỉ trang. */
export function useSearchFilters() {
  const [params, setParams] = useSearchParams()
  const { filters, notice } = usableFilters(readFilters(params))
  const query = filtersToQuery(filters)

  // Địa chỉ trang đổi chậm hơn một chút so với lúc bấm. Bấm nhanh hai lần thì lần hai phải tính từ kết quả của lần
  // một, nên ghi bộ lọc mới nhất vào đây.
  const latest = useRef(filters)
  useEffect(() => {
    latest.current = filters
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `query` đại diện cho `filters`
  }, [query])

  function update(changes: Partial<RoomFilters>) {
    latest.current = { ...latest.current, ...changes }
    // Đổi số khách không tạo thêm bước trong lịch sử: bấm Back sẽ bỏ cả bộ lọc, không lùi từng lần bấm "+".
    setParams(filtersToQuery(latest.current), { replace: 'guests' in changes })
  }
  function toggleAmenity(code: AmenityCode) {
    const chosen = latest.current.amenities ?? []
    update({ amenities: chosen.includes(code) ? chosen.filter((item) => item !== code) : [...chosen, code] })
  }
  const clearAll = () => setParams(filtersToQuery({ sort: filters.sort }))

  return { filters, notice, query, update, toggleAmenity, clearAll }
}
