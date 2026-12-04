import { useQuery } from '@tanstack/react-query'
import { SlidersHorizontal, Sparkles } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import DucAvatar from '../chat/DucAvatar'
import { useDuc } from '../chat/DucContext'
import CategoryChips from '../components/home/CategoryChips'
import DestinationTiles from '../components/home/DestinationTiles'
import Hero from '../components/home/Hero'
import RoomTile from '../components/RoomTile'
import SearchFilters from '../components/SearchFilters'
import { Alert, Button } from '../components/ui'
import { apiFetch, errorMessage } from '../lib/api'
import { filtersToQuery, readFilters, type RoomFilters } from '../lib/filters'
import { AMENITY_LABELS, formatDate } from '../lib/format'
import type { AmenityCode, RoomSearchItem } from '../lib/types'

/** The current filters as a sentence Đức can work from. */
function describeFilters(f: RoomFilters): string {
  const parts = [f.province ? `ở ${f.province}` : '', f.guests ? `cho ${f.guests} khách` : '']
  if (f.checkIn && f.checkOut) parts.push(`từ ${formatDate(f.checkIn)} đến ${formatDate(f.checkOut)}`)
  if (f.maxPrice) parts.push(`dưới ${Number(f.maxPrice).toLocaleString('vi-VN')}đ/đêm`)
  if (f.amenities?.length) parts.push(`có ${f.amenities.map((a) => AMENITY_LABELS[a] ?? a).join(', ')}`)
  return `Tìm giúp mình homestay ${parts.filter(Boolean).join(', ')}`.trim()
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
  const filters = readFilters(params)
  const query = filtersToQuery(filters)
  const rooms = useQuery({
    queryKey: ['rooms', 'search', query],
    queryFn: () => apiFetch<RoomSearchItem[]>(`/rooms/search?${query}${query ? '&' : ''}limit=30`, { auth: false }),
  })
  const stay = filters.checkIn && filters.checkOut ? `?checkIn=${filters.checkIn}&checkOut=${filters.checkOut}` : ''
  const update = (patch: Partial<RoomFilters>) => setParams(filtersToQuery({ ...filters, ...patch }))
  const toggleAmenity = (code: AmenityCode) => {
    const cur = filters.amenities ?? []
    update({ amenities: cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code] })
  }
  const total = rooms.data ? (rooms.data.meta?.total ?? rooms.data.data.length) : 0

  return (
    <div className="space-y-10">
      <Hero />
      <DestinationTiles selected={filters.province} onSelect={(province) => update({ province })} />

      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-navy-900">{filters.province ? `Homestay ở ${filters.province}` : 'Tìm homestay'}</h2>
            {rooms.data && <p className="text-sm text-muted">{total} phòng phù hợp</p>}
          </div>
          <CategoryChips selected={filters.amenities ?? []} onToggle={toggleAmenity} />
        </div>

        <details className="group rounded-2xl border border-line bg-white" open={Boolean(filters.checkIn || filters.guests || filters.minPrice || filters.maxPrice)}>
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold text-navy-900">
            <SlidersHorizontal aria-hidden className="size-4" strokeWidth={1.8} />
            Lọc theo ngày, số khách, giá
          </summary>
          <div className="border-t border-line p-4">
            <SearchFilters key={query} initial={filters} onSearch={(f) => setParams(filtersToQuery(f))} />
          </div>
        </details>

        {rooms.isLoading && <SkeletonGrid />}
        {rooms.isError && <Alert>{errorMessage(rooms.error)}</Alert>}
        {rooms.data && total === 0 && (
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-line bg-white px-6 py-12 text-center">
            <DucAvatar mood="sorry" size={88} testId="duc-empty" />
            <p className="font-display text-xl font-bold text-navy-900">Chưa có phòng phù hợp</p>
            <p className="max-w-md text-sm text-muted">Thử bỏ bớt điều kiện, hoặc để Đức tìm giúp: mình có thể gợi ý ngày khác hay điểm đến gần đó.</p>
            <Button onClick={() => ask(describeFilters(filters))}>
              <Sparkles aria-hidden className="size-4" strokeWidth={1.8} />
              Nhờ Đức tìm giúp
            </Button>
          </div>
        )}
        {rooms.data && total > 0 && (
          <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {rooms.data.data.map((r) => (
              <RoomTile key={r.id} room={r} href={`/homestays/${r.homestay.id}${stay}#room-${r.id}`} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
