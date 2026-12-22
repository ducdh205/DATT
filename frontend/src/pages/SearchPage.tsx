import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import { SlidersHorizontal, Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigationType, useSearchParams } from 'react-router-dom'
import DucAvatar from '../chat/DucAvatar'
import { useDuc } from '../chat/DucContext'
import CategoryChips from '../components/home/CategoryChips'
import { stayProblem } from '../components/home/stay'
import RoomTile from '../components/RoomTile'
import SearchFilters, { priceLabel } from '../components/SearchFilters'
import { Alert, Button, Select } from '../components/ui'
import { apiFetch, errorMessage } from '../lib/api'
import { cx } from '../lib/cx'
import { filtersToQuery, readFilters, type RoomFilters } from '../lib/filters'
import { AMENITY_LABELS, formatDate, formatDayMonth } from '../lib/format'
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

const isWhole = (v?: string) => !!v && /^\d+$/.test(v)

/**
 * Filters from the URL without the values the API rejects, so an old or hand-edited link still shows rooms.
 * `notice` says why the dates were dropped (they may simply have passed).
 */
function usableFilters(raw: RoomFilters): { filters: RoomFilters; notice: string | null } {
  const notice = stayProblem(raw.checkIn, raw.checkOut)
  const guests = Number(raw.guests)
  const filters: RoomFilters = {
    ...raw,
    ...(notice ? { checkIn: undefined, checkOut: undefined } : {}),
    guests: isWhole(raw.guests) && guests >= 1 && guests <= 50 ? raw.guests : undefined,
    minPrice: isWhole(raw.minPrice) ? raw.minPrice : undefined,
    maxPrice: isWhole(raw.maxPrice) ? raw.maxPrice : undefined,
    amenities: raw.amenities?.filter((a) => a in AMENITY_LABELS),
    sort: raw.sort === 'price_asc' || raw.sort === 'price_desc' ? raw.sort : undefined,
  }
  return { filters, notice }
}

/** Filters set in the bar, each with what clears it. Amenities are not here: their chips switch off with a tap. */
function activeFilters(f: RoomFilters): { label: string; clear: Partial<RoomFilters> }[] {
  const out: { label: string; clear: Partial<RoomFilters> }[] = []
  if (f.province) out.push({ label: f.province, clear: { province: undefined } })
  if (f.checkIn && f.checkOut) out.push({ label: `${formatDayMonth(f.checkIn)} – ${formatDayMonth(f.checkOut)}`, clear: { checkIn: undefined, checkOut: undefined } })
  if (f.guests) out.push({ label: `${f.guests} khách`, clear: { guests: undefined } })
  if (f.minPrice || f.maxPrice) out.push({ label: priceLabel(f), clear: { minPrice: undefined, maxPrice: undefined } })
  return out
}

/** Takes one room of each homestay in turn, so rooms of the same homestay do not sit side by side. */
function mixHomestays(rooms: RoomSearchItem[]): RoomSearchItem[] {
  const placed = new Map<number, number>() // homestay id → rooms already seen
  const withTurn = rooms.map((room) => {
    const turn = placed.get(room.homestay.id) ?? 0
    placed.set(room.homestay.id, turn + 1)
    return { room, turn }
  })
  return withTurn.sort((a, b) => a.turn - b.turn).map((x) => x.room) // stable sort: API order within a turn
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
  // On phones the filter bar is folded behind a button so results show first; from lg up it is always open.
  const [filtersOpen, setFiltersOpen] = useState(false)
  const { filters, notice } = usableFilters(readFilters(params))
  const query = filtersToQuery(filters)
  const rooms = useInfiniteQuery({
    queryKey: ['rooms', 'search', query],
    queryFn: ({ pageParam }) =>
      apiFetch<RoomSearchItem[]>(`/rooms/search?${query}${query ? '&' : ''}page=${pageParam}&limit=${PAGE_SIZE}`, { auth: false }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta && last.meta.page * last.meta.limit < last.meta.total ? last.meta.page + 1 : undefined),
    placeholderData: keepPreviousData, // old results stay (dimmed) while a filter change loads
  })
  // Mixed page by page, so "Xem thêm" never moves the rooms already on screen. A price sort keeps the API order.
  const list = rooms.data?.pages.flatMap((p) => (filters.sort ? p.data : mixHomestays(p.data))) ?? []
  const total = rooms.data ? (rooms.data.pages[0]?.meta?.total ?? list.length) : 0
  const searching = rooms.isLoading || rooms.isPlaceholderData // the count on hand is not for these filters yet
  const inBar = activeFilters(filters)
  const active = inBar.length + (filters.amenities?.length ?? 0)
  const stay = filtersToQuery({ checkIn: filters.checkIn, checkOut: filters.checkOut, guests: filters.guests })
  // The router applies a new URL a moment later: two quick taps must build on each other, not on the old filters.
  const latest = useRef(filters)
  useEffect(() => {
    latest.current = filters
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `query` stands for the filters
  }, [query])
  const update = (patch: Partial<RoomFilters>) => {
    latest.current = { ...latest.current, ...patch }
    // Guest steps replace the history entry: Back should undo a filter, not one tap on "+".
    setParams(filtersToQuery(latest.current), { replace: 'guests' in patch })
  }
  const toggleAmenity = (code: AmenityCode) => {
    const cur = latest.current.amenities ?? []
    update({ amenities: cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code] })
  }
  const clearAll = () => setParams(filtersToQuery({ sort: filters.sort }))

  // Opened from a link further down another page: start at the top. Back keeps the browser's own position.
  const navigation = useNavigationType()
  useEffect(() => {
    if (navigation !== 'POP') window.scrollTo(0, 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the page opens, not on each filter change
  }, [])

  return (
    <div className="space-y-6">
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1.5">
            <h1 className="font-display text-3xl font-bold text-navy-900">{filters.province ? `Homestay ở ${filters.province}` : 'Tìm homestay'}</h1>
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
              <span role="status">{searching ? 'Đang tìm…' : rooms.isError ? 'Chưa tải được phòng' : `${total} phòng phù hợp`}</span>
              {inBar.map((a) => (
                <button
                  key={a.label}
                  type="button"
                  aria-label={`Bỏ lọc ${a.label}`}
                  onClick={() => update(a.clear)}
                  className="inline-flex items-center gap-1 rounded-full border border-silver-200 bg-white py-0.5 pr-1.5 pl-2.5 font-medium text-navy-900 hover:border-navy-900"
                >
                  {a.label}
                  <X aria-hidden className="size-3.5 text-muted" strokeWidth={2} />
                </button>
              ))}
              {active > 0 && (
                <button type="button" onClick={clearAll} className="px-1 font-semibold text-ocean-500 hover:underline">
                  Xoá lọc
                </button>
              )}
            </div>
          </div>
          <div className="flex w-full gap-2 lg:w-52">
            <Button
              variant="secondary"
              className="flex-1 lg:hidden"
              aria-expanded={filtersOpen}
              aria-controls="search-filters"
              onClick={() => setFiltersOpen((o) => !o)}
            >
              <SlidersHorizontal aria-hidden className="size-4" strokeWidth={1.8} />
              {filtersOpen ? 'Ẩn bộ lọc' : 'Bộ lọc'}
              {inBar.length > 0 && <span className="rounded-full bg-navy-900 px-2 text-xs text-white">{inBar.length}</span>}
            </Button>
            <Select aria-label="Sắp xếp" className="flex-1" value={filters.sort ?? ''} onChange={(e) => update({ sort: e.target.value })}>
              <option value="">Sắp xếp</option>
              <option value="price_asc">Giá thấp trước</option>
              <option value="price_desc">Giá cao trước</option>
            </Select>
          </div>
        </div>

        <div id="search-filters" className={cx('space-y-3', !filtersOpen && 'hidden lg:block')}>
          <SearchFilters filters={filters} onChange={update} />
          <Button className="w-full lg:hidden" onClick={() => setFiltersOpen(false)}>
            {searching ? 'Đang tìm…' : total > 0 ? `Xem ${total} phòng` : 'Đóng bộ lọc'}
          </Button>
        </div>
        <CategoryChips filters={filters} onStay={update} onToggle={toggleAmenity} />
        {notice && <Alert tone="info">{notice} Đang hiện mọi phòng, bạn chọn lại ngày nhé.</Alert>}

        {rooms.isLoading && <SkeletonGrid />}
        {rooms.isError && (
          <Alert>
            {errorMessage(rooms.error)}{' '}
            <button type="button" onClick={() => rooms.refetch()} className="font-semibold underline">
              Thử lại
            </button>
          </Alert>
        )}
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
              <RoomTile key={r.id} room={r} href={`/homestays/${r.homestay.id}${stay && `?${stay}`}#room-${r.id}`} />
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
