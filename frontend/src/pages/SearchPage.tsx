import { useInfiniteQuery } from '@tanstack/react-query'
import { SlidersHorizontal, Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import DucAvatar from '../chat/DucAvatar'
import { useDuc } from '../chat/DucContext'
import CategoryChips from '../components/home/CategoryChips'
import RoomTile from '../components/RoomTile'
import SearchFilters from '../components/SearchFilters'
import { Alert, Button, Card, Select } from '../components/ui'
import { apiFetch, errorMessage } from '../lib/api'
import { cx } from '../lib/cx'
import { filtersToQuery, readFilters, type RoomFilters } from '../lib/filters'
import { AMENITY_LABELS, formatDate } from '../lib/format'
import type { AmenityCode, RoomSearchItem } from '../lib/types'

const PAGE_SIZE = 30

/** The current filters as a sentence Đức can work from. */
function describeFilters(f: RoomFilters): string {
  const parts = [f.province ? `ở ${f.province}` : '', f.guests ? `cho ${f.guests} khách` : '']
  if (f.checkIn && f.checkOut) parts.push(`từ ${formatDate(f.checkIn)} đến ${formatDate(f.checkOut)}`)
  if (f.maxPrice) parts.push(`dưới ${Number(f.maxPrice).toLocaleString('vi-VN')}đ/đêm`)
  if (f.amenities?.length) parts.push(`có ${f.amenities.map((a) => AMENITY_LABELS[a] ?? a).join(', ')}`)
  return `Tìm giúp mình homestay ${parts.filter(Boolean).join(', ')}`.trim()
}

/** How many filters are set: dates and the price range count once each. */
function countFilters(f: RoomFilters): number {
  return [f.province, f.checkIn || f.checkOut, f.guests, f.minPrice || f.maxPrice].filter(Boolean).length + (f.amenities?.length ?? 0)
}

function SkeletonGrid() {
  return (
    <div aria-label="Đang tìm phòng" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="animate-pulse space-y-3">
          <div className="aspect-[4/3] rounded-2xl bg-mist-100" />
          <div className="h-4 w-2/3 rounded bg-mist-100" />
          <div className="h-4 w-1/3 rounded bg-mist-100" />
        </div>
      ))}
    </div>
  )
}

export default function SearchPage() {
  const [params, setParams] = useSearchParams()
  const { ask } = useDuc()
  // On phones the filter form is folded behind a button so results show first; from lg up it is always open.
  const [filtersOpen, setFiltersOpen] = useState(false)
  const filters = readFilters(params)
  const query = filtersToQuery(filters)
  const rooms = useInfiniteQuery({
    queryKey: ['rooms', 'search', query],
    queryFn: ({ pageParam }) =>
      apiFetch<RoomSearchItem[]>(`/rooms/search?${query}${query ? '&' : ''}page=${pageParam}&limit=${PAGE_SIZE}`, { auth: false }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta && last.meta.page * last.meta.limit < last.meta.total ? last.meta.page + 1 : undefined),
  })
  const list = rooms.data?.pages.flatMap((p) => p.data) ?? []
  const total = rooms.data ? (rooms.data.pages[0]?.meta?.total ?? list.length) : 0
  const active = countFilters(filters)
  const stay = filters.checkIn && filters.checkOut ? `?checkIn=${filters.checkIn}&checkOut=${filters.checkOut}` : ''
  const update = (patch: Partial<RoomFilters>) => setParams(filtersToQuery({ ...filters, ...patch }))
  const toggleAmenity = (code: AmenityCode) => {
    const cur = filters.amenities ?? []
    update({ amenities: cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code] })
  }
  const clearAll = () => setParams('')

  return (
    <div className="space-y-6">
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-bold text-navy-900">{filters.province ? `Homestay ở ${filters.province}` : 'Tìm homestay'}</h1>
            <p className="flex items-center gap-3 text-sm text-muted">
              {rooms.data ? `${total} phòng phù hợp` : 'Đang tìm…'}
              {active > 0 && (
                <button type="button" onClick={clearAll} className="inline-flex items-center gap-1 font-semibold text-ocean-500 hover:underline">
                  <X aria-hidden className="size-3.5" strokeWidth={2} />
                  Xoá lọc
                </button>
              )}
            </p>
          </div>
          <CategoryChips selected={filters.amenities ?? []} onToggle={toggleAmenity} />
        </div>

        <Button
          variant="secondary"
          className="w-full lg:hidden"
          aria-expanded={filtersOpen}
          aria-controls="search-filters"
          onClick={() => setFiltersOpen((o) => !o)}
        >
          <SlidersHorizontal aria-hidden className="size-4" strokeWidth={1.8} />
          {filtersOpen ? 'Ẩn bộ lọc' : 'Bộ lọc'}
          {active > 0 && <span className="rounded-full bg-navy-900 px-2 text-xs text-white">{active}</span>}
        </Button>
        <div id="search-filters" className={cx(!filtersOpen && 'hidden lg:block')}>
          <Card className="p-4">
            <SearchFilters
              key={query}
              initial={filters}
              onSearch={(f) => {
                setFiltersOpen(false)
                setParams(filtersToQuery(f))
              }}
            />
          </Card>
        </div>

        {total > 1 && (
          <div className="flex justify-end">
            <div className="w-52">
              <Select aria-label="Sắp xếp" value={filters.sort ?? ''} onChange={(e) => update({ sort: e.target.value })}>
                <option value="">Sắp xếp: mặc định</option>
                <option value="price_asc">Giá thấp trước</option>
                <option value="price_desc">Giá cao trước</option>
              </Select>
            </div>
          </div>
        )}

        {rooms.isLoading && <SkeletonGrid />}
        {rooms.isError && <Alert>{errorMessage(rooms.error)}</Alert>}
        {rooms.data && total === 0 && (
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-line bg-white px-6 py-12 text-center">
            <DucAvatar mood="sorry" size={88} testId="duc-empty" />
            <p className="font-display text-xl font-bold text-navy-900">Chưa có phòng phù hợp</p>
            <p className="max-w-md text-sm text-muted">Bỏ bớt điều kiện, hoặc để Đức gợi ý ngày, nơi khác.</p>
            <div className="flex flex-wrap justify-center gap-2">
              {active > 0 && (
                <Button variant="secondary" onClick={clearAll}>
                  <X aria-hidden className="size-4" strokeWidth={1.8} />
                  Xoá bộ lọc
                </Button>
              )}
              <Button onClick={() => ask(describeFilters(filters))}>
                <Sparkles aria-hidden className="size-4" strokeWidth={1.8} />
                Nhờ Đức tìm giúp
              </Button>
            </div>
          </div>
        )}
        {list.length > 0 && (
          <div className={cx('grid gap-x-6 gap-y-8 transition-opacity sm:grid-cols-2 lg:grid-cols-3', rooms.isFetching && !rooms.isFetchingNextPage && 'opacity-60')}>
            {list.map((r) => (
              <RoomTile key={r.id} room={r} href={`/homestays/${r.homestay.id}${stay}#room-${r.id}`} />
            ))}
          </div>
        )}
        {rooms.hasNextPage && (
          <div className="flex justify-center pt-2">
            <Button variant="secondary" disabled={rooms.isFetchingNextPage} onClick={() => rooms.fetchNextPage()}>
              {rooms.isFetchingNextPage ? 'Đang tải…' : `Xem thêm (còn ${total - list.length} phòng)`}
            </Button>
          </div>
        )}
      </section>
    </div>
  )
}
