import { SlidersHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigationType } from 'react-router-dom'
import CategoryChips from '../components/home/CategoryChips'
import RoomTile from '../components/RoomTile'
import ActiveFilters from '../components/search/ActiveFilters'
import { listActiveFilters } from '../components/search/listActiveFilters'
import NoRooms from '../components/search/NoRooms'
import SkeletonGrid from '../components/search/SkeletonGrid'
import { useRoomSearch } from '../components/search/useRoomSearch'
import { useSearchFilters } from '../components/search/useSearchFilters'
import SearchFilters from '../components/SearchFilters'
import { Alert, Button, Select } from '../components/ui'
import { errorMessage } from '../lib/api'
import { cx } from '../lib/cx'
import { filtersToQuery } from '../lib/filters'

export default function SearchPage() {
  const { filters, notice, query, update, toggleAmenity, clearAll } = useSearchFilters()
  const { search, rooms, total, searching } = useRoomSearch(query, Boolean(filters.sort))
  // Trên điện thoại bộ lọc được gấp lại để thấy phòng ngay. Màn hình rộng thì luôn mở.
  const [filtersOpen, setFiltersOpen] = useState(false)

  const inBar = listActiveFilters(filters)
  const hasFilters = inBar.length > 0 || Boolean(filters.amenities?.length)
  // Ngày và số khách được mang theo sang trang chi tiết.
  const stay = filtersToQuery({ checkIn: filters.checkIn, checkOut: filters.checkOut, guests: filters.guests })

  let status = `${total} phòng phù hợp`
  if (search.isError) status = 'Chưa tải được phòng'
  if (searching) status = 'Đang tìm…'
  let closeLabel = total > 0 ? `Xem ${total} phòng` : 'Đóng bộ lọc'
  if (searching) closeLabel = 'Đang tìm…'

  // Mở từ link ở trang khác thì về đầu trang. Bấm Back ('POP') thì giữ vị trí cũ do trình duyệt nhớ.
  const navigation = useNavigationType()
  useEffect(() => {
    if (navigation !== 'POP') window.scrollTo(0, 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chạy khi mở trang, không chạy khi đổi bộ lọc
  }, [])

  return (
    <div className="space-y-6">
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1.5">
            <h1 className="font-display text-3xl font-bold text-navy-900">{filters.province ? `Homestay ở ${filters.province}` : 'Tìm homestay'}</h1>
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
              <span role="status">{status}</span>
              <ActiveFilters items={inBar} showClearAll={hasFilters} onClear={(filter) => update(filter.clear)} onClearAll={clearAll} />
            </div>
          </div>
          <div className="flex w-full gap-2 lg:w-52">
            <Button
              variant="secondary"
              className="flex-1 lg:hidden"
              aria-expanded={filtersOpen}
              aria-controls="search-filters"
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <SlidersHorizontal aria-hidden className="size-4 max-[359px]:hidden" strokeWidth={1.8} />
              <span className="whitespace-nowrap">{filtersOpen ? 'Ẩn bộ lọc' : 'Bộ lọc'}</span>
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
            {closeLabel}
          </Button>
        </div>
        <CategoryChips filters={filters} onStay={update} onToggle={toggleAmenity} />
        {notice && <Alert tone="info">{notice} Đang hiện mọi phòng, bạn chọn lại ngày nhé.</Alert>}

        {search.isLoading && <SkeletonGrid />}
        {search.isError && (
          <Alert>
            {errorMessage(search.error)}{' '}
            <button type="button" onClick={() => search.refetch()} className="font-semibold underline">
              Thử lại
            </button>
          </Alert>
        )}
        {search.data && total === 0 && <NoRooms filters={filters} hasFilters={hasFilters} onClear={clearAll} />}
        {rooms.length > 0 && (
          <div className={cx('grid gap-x-6 gap-y-8 transition-opacity sm:grid-cols-2 lg:grid-cols-3', search.isFetching && !search.isFetchingNextPage && 'opacity-60')}>
            {rooms.map((room) => (
              <RoomTile key={room.id} room={room} href={`/homestays/${room.homestay.id}${stay && `?${stay}`}#room-${room.id}`} />
            ))}
          </div>
        )}
        {search.hasNextPage && (
          <div className="flex justify-center pt-2">
            <Button variant="secondary" disabled={search.isFetchingNextPage} onClick={() => search.fetchNextPage()}>
              {search.isFetchingNextPage ? 'Đang tải…' : `Xem thêm (còn ${total - rooms.length} phòng)`}
            </Button>
          </div>
        )}
      </section>
    </div>
  )
}
