import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import AddHomestayLink from '../../components/host/AddHomestayLink'
import FilterTabs from '../../components/host/FilterTabs'
import HomestayList from '../../components/host/HomestayList'
import NoHomestay from '../../components/host/NoHomestay'
import RoomFilters from '../../components/host/RoomFilters'
import RoomRow from '../../components/host/RoomRow'
import { useHostRooms } from '../../components/host/useHostRooms'
import { Card, PageAlert, PageTitle, QueryStatus } from '../../components/ui'
import { apiFetch } from '../../lib/api'
import { queryKeys } from '../../lib/queryKeys'
import type { Homestay, HostRoom } from '../../lib/types'
import { useDebounced } from '../../lib/useDebounced'
import { useUrlParams } from '../../lib/useUrlParams'

type View = '' | 'active' | 'inactive' | 'homestays'

/** Đổi tham số trên địa chỉ trang thành tham số của API /host/rooms. */
function toApiQuery(params: URLSearchParams, search: string): string {
  const [sort, order] = (params.get('sort') ?? 'name-asc').split('-')
  const query = new URLSearchParams({ sort, order })
  if (search) query.set('q', search)
  for (const name of ['homestayId', 'roomType']) {
    const value = params.get(name)
    if (value) query.set(name, value)
  }
  const view = params.get('view')
  if (view === 'active' || view === 'inactive') query.set('status', view)
  return query.toString()
}

function AddRoomLink({ homestayId }: { homestayId: string }) {
  return (
    <Link
      to={`/host/rooms/new${homestayId ? `?homestayId=${homestayId}` : ''}`}
      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-navy-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-navy-700"
    >
      <Plus aria-hidden className="size-4" />
      Thêm phòng
    </Link>
  )
}

/** /host/rooms: danh sách phòng, và tab cuối là các homestay với giờ nhận, trả phòng. */
export default function HostRoomsPage() {
  const { params, setParam } = useUrlParams()
  const homestayId = params.get('homestayId') ?? ''
  const view = (params.get('view') ?? '') as View
  const [search, setSearch] = useState(params.get('q') ?? '')
  const debouncedSearch = useDebounced(search.trim(), 300)

  const { list, summary, error, toggle, remove, busy } = useHostRooms(toApiQuery(params, debouncedSearch))
  const homestays = useQuery({ queryKey: queryKeys.hostHomestays, queryFn: () => apiFetch<Homestay[]>('/host/homestays') })
  const rooms = list.data?.data
  const hasNoHomestay = homestays.data?.data.length === 0

  function confirmRemove(room: HostRoom) {
    if (window.confirm(`Xóa phòng "${room.name}"?`)) remove.mutate(room)
  }

  return (
    <div>
      <PageTitle
        actions={
          <>
            {view === 'homestays' && !hasNoHomestay && <AddHomestayLink />}
            {view !== 'homestays' && !hasNoHomestay && <AddRoomLink homestayId={homestayId} />}
          </>
        }
      >
        Phòng
      </PageTitle>
      <FilterTabs<View>
        label="Xem"
        options={[
          { value: '', label: 'Tất cả phòng', count: summary?.total },
          { value: 'active', label: 'Đang mở', count: summary?.active },
          { value: 'inactive', label: 'Tạm ngưng', count: summary?.inactive },
          { value: 'homestays', label: 'Homestay & giờ nhận trả', count: homestays.data?.data.length },
        ]}
        value={view}
        onChange={(next) => setParam('view', next)}
      />
      {error && <PageAlert>{error}</PageAlert>}

      {view === 'homestays' && <HomestayList query={homestays} />}
      {view !== 'homestays' && hasNoHomestay && <NoHomestay />}
      {view !== 'homestays' && !hasNoHomestay && (
        <>
          <RoomFilters search={search} onSearch={setSearch} homestays={homestays.data?.data ?? []} params={params} setParam={setParam} />
          <QueryStatus query={list} />
          {rooms?.length === 0 && <Card className="py-10 text-center text-muted">Không có phòng nào phù hợp.</Card>}
          {rooms && rooms.length > 0 && (
            <Card className="p-0!">
              <ul className="divide-y divide-mist-100">
                {rooms.map((room) => (
                  <RoomRow key={room.id} room={room} busy={busy} onToggle={() => toggle.mutate(room)} onRemove={() => confirmRemove(room)} />
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
