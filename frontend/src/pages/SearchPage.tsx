import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import SearchFilters, { filtersToQuery, type RoomFilters } from '../components/SearchFilters'
import { Alert, Badge, Card, PageTitle } from '../components/ui'
import { apiFetch, errorMessage } from '../lib/api'
import { AMENITY_LABELS, formatVnd } from '../lib/format'
import type { AmenityCode, RoomSearchItem } from '../lib/types'

function readFilters(p: URLSearchParams): RoomFilters {
  const get = (k: string) => p.get(k) ?? undefined
  return {
    province: get('province'),
    checkIn: get('checkIn'),
    checkOut: get('checkOut'),
    guests: get('guests'),
    minPrice: get('minPrice'),
    maxPrice: get('maxPrice'),
    amenities: (p.get('amenities')?.split(',').filter(Boolean) ?? []) as AmenityCode[],
  }
}

export default function SearchPage() {
  const [params, setParams] = useSearchParams()
  const filters = readFilters(params)
  const query = filtersToQuery(filters)
  const rooms = useQuery({
    queryKey: ['rooms', 'search', query],
    queryFn: () => apiFetch<RoomSearchItem[]>(`/rooms/search?${query}${query ? '&' : ''}limit=30`, { auth: false }),
  })
  const stay = filters.checkIn && filters.checkOut ? `?checkIn=${filters.checkIn}&checkOut=${filters.checkOut}` : ''

  return (
    <div className="space-y-6">
      <PageTitle>Tìm homestay</PageTitle>
      <SearchFilters key={query} initial={filters} onSearch={(f) => setParams(filtersToQuery(f))} />
      {rooms.isLoading && <p className="text-slate-500">Đang tìm...</p>}
      {rooms.isError && <Alert>{errorMessage(rooms.error)}</Alert>}
      {rooms.data && (
        <>
          <p className="text-sm text-slate-600">{rooms.data.meta?.total ?? rooms.data.data.length} phòng phù hợp</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rooms.data.data.map((r) => (
              <Link key={r.id} to={`/homestays/${r.homestay.id}${stay}#room-${r.id}`} className="group">
                <Card className="h-full transition-shadow group-hover:shadow-md">
                  <p className="text-xs uppercase tracking-wide text-slate-500">
                    {r.homestay.province}
                    {r.homestay.district ? ` · ${r.homestay.district}` : ''}
                  </p>
                  <h2 className="mt-1 font-semibold text-slate-900 group-hover:text-teal-800">{r.name}</h2>
                  <p className="text-sm text-slate-600">{r.homestay.name}</p>
                  <p className="mt-2 text-sm text-slate-600">
                    {r.roomType} · tối đa {r.capacity} khách
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {r.amenities.slice(0, 5).map((a) => (
                      <Badge key={a}>{AMENITY_LABELS[a] ?? a}</Badge>
                    ))}
                  </div>
                  <p className="mt-3 font-semibold text-teal-800">
                    {r.totalPrice !== undefined ? (
                      <>
                        {formatVnd(r.totalPrice)} <span className="text-sm font-normal text-slate-500">/ {r.nights} đêm</span>
                      </>
                    ) : (
                      <>
                        {formatVnd(r.pricePerNight)} <span className="text-sm font-normal text-slate-500">/ đêm</span>
                      </>
                    )}
                  </p>
                </Card>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
