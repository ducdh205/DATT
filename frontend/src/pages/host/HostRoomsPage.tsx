import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ImageOff, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import FilterTabs from '../../components/host/FilterTabs'
import HomestayTimes from '../../components/host/HomestayTimes'
import { Badge, Button, Card, Input, PageAlert, PageTitle, QueryStatus, Select } from '../../components/ui'
import { apiFetch, errorMessage } from '../../lib/api'
import { cx } from '../../lib/cx'
import { ROOM_TYPE_LABELS, formatVnd, roomTypeLabel } from '../../lib/format'
import type { Homestay, HostRoom, RoomSummary } from '../../lib/types'

const HOMESTAY_STATUS: Record<string, { label: string; tone: 'emerald' | 'amber' | 'slate' }> = {
  published: { label: 'Đang hiển thị', tone: 'emerald' },
  pending_review: { label: 'Chờ duyệt', tone: 'amber' },
  hidden: { label: 'Đã ẩn', tone: 'slate' },
}

const SORTS = [
  { value: 'name-asc', label: 'Tên A → Z' },
  { value: 'price-asc', label: 'Giá thấp → cao' },
  { value: 'price-desc', label: 'Giá cao → thấp' },
  { value: 'capacity-desc', label: 'Sức chứa' },
  { value: 'createdAt-desc', label: 'Mới thêm' },
]

function Cover({ room }: { room: HostRoom }) {
  return room.coverImage ? (
    <img src={room.coverImage} alt={room.name} loading="lazy" className="size-14 shrink-0 rounded-lg object-cover" />
  ) : (
    <span className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-mist-100 text-muted" title="Chưa có ảnh">
      <ImageOff aria-hidden className="size-5" />
    </span>
  )
}

/** On/off switch: open for guests, or paused. Reversible, so it acts at once. */
function OpenSwitch({ room, busy, onToggle }: { room: HostRoom; busy: boolean; onToggle: () => void }) {
  const on = room.status === 'active'
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`Nhận khách: ${room.name}`}
      disabled={busy}
      onClick={onToggle}
      className="inline-flex items-center gap-2 text-sm disabled:opacity-50 md:w-32"
    >
      <span className={cx('flex h-5 w-9 items-center rounded-full p-0.5 transition-colors', on ? 'bg-emerald-600' : 'bg-silver-200')}>
        <span className={cx('size-4 rounded-full bg-white shadow-sm transition-transform', on && 'translate-x-4')} />
      </span>
      <span className={on ? 'text-ink' : 'text-muted'}>{on ? 'Đang mở' : 'Tạm ngưng'}</span>
    </button>
  )
}

/** One room: photo, name and facts, price, open switch, actions. One line on desktop, two on phones. */
function RoomRow({ room: r, busy, onToggle, onRemove }: { room: HostRoom; busy: boolean; onToggle: () => void; onRemove: () => void }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 text-sm sm:px-4 md:gap-x-8">
      <div className={cx('flex min-w-0 flex-1 basis-full items-center gap-3 md:basis-0', r.status === 'inactive' && 'opacity-60')}>
        <Cover room={r} />
        <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0">
            <Link to={`/host/rooms/${r.id}`} className="font-semibold text-navy-900 hover:underline">
              {r.name}
            </Link>
            <p className="text-muted">
              {r.homestay.name} · {roomTypeLabel(r.roomType)} · {r.capacity} khách
            </p>
          </div>
          <div className="flex shrink-0 items-baseline gap-2 sm:block sm:text-right">
            <p className="font-semibold text-navy-900">{formatVnd(r.pricePerNight)}</p>
            {r.weekendPrice ? <p className="text-xs text-muted">T6–T7 {formatVnd(r.weekendPrice)}</p> : null}
          </div>
        </div>
      </div>
      <OpenSwitch room={r} busy={busy} onToggle={onToggle} />
      <div className="ml-auto flex gap-1">
        <Link to={`/host/rooms/${r.id}`} className="rounded-xl border border-silver-200 px-3 py-1.5 font-semibold text-navy-900 hover:bg-mist-100">
          Sửa
        </Link>
        <Button variant="ghost" className="px-2.5 text-muted hover:text-rose-700" aria-label={`Xóa ${r.name}`} title="Xóa phòng" disabled={busy} onClick={onRemove}>
          <Trash2 aria-hidden className="size-4" />
        </Button>
      </div>
    </li>
  )
}

function HomestayRow({ h }: { h: Homestay }) {
  const st = HOMESTAY_STATUS[h.status] ?? { label: h.status, tone: 'slate' as const }
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-3 sm:px-4">
      <div>
        <h2 className="flex flex-wrap items-center gap-2 font-semibold text-navy-900">
          <Link to={`/homestays/${h.id}`} className="hover:underline">
            {h.name}
          </Link>
          <Badge tone={st.tone}>{st.label}</Badge>
        </h2>
        {h.adminHiddenReason && <p className="mt-1 text-sm font-medium text-rose-700">Bị admin ẩn: {h.adminHiddenReason}</p>}
        <p className="text-sm text-muted">
          {h.province} · {h.address}
        </p>
      </div>
      <HomestayTimes homestay={h} />
    </li>
  )
}

/** Debounced copy of `value`: follows it once it stops changing for `ms`. */
function useDebounced(value: string, ms: number) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

type View = '' | 'active' | 'inactive' | 'homestays'

/** /host/rooms: rooms (all / open / paused) and, in the last tab, the homestays with their check-in and check-out times. */
export default function HostRoomsPage() {
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [text, setText] = useState(params.get('q') ?? '')
  const q = useDebounced(text.trim(), 300)
  const [error, setError] = useState<string | null>(null)

  const homestayId = params.get('homestayId') ?? ''
  const view = (params.get('view') ?? '') as View
  const roomType = params.get('roomType') ?? ''
  const sort = params.get('sort') ?? 'name-asc'
  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const [sortBy, order] = sort.split('-')
  const query = new URLSearchParams({ sort: sortBy, order })
  if (q) query.set('q', q)
  if (homestayId) query.set('homestayId', homestayId)
  if (view === 'active' || view === 'inactive') query.set('status', view)
  if (roomType) query.set('roomType', roomType)

  const rooms = useQuery({
    queryKey: ['host', 'rooms', query.toString()],
    queryFn: () => apiFetch<HostRoom[]>(`/host/rooms?${query}`),
    placeholderData: (previous) => previous, // keep the list and the counts while a filter loads
  })
  const homestays = useQuery({ queryKey: ['host', 'homestays'], queryFn: () => apiFetch<Homestay[]>('/host/homestays') })
  const summary = (rooms.data?.meta as { summary?: RoomSummary } | undefined)?.summary

  const refresh = {
    onSuccess: () => {
      setError(null)
      return qc.invalidateQueries({ queryKey: ['host'] })
    },
    onError: (e: unknown) => setError(errorMessage(e)),
  }
  const remove = useMutation({ mutationFn: (id: number) => apiFetch(`/rooms/${id}`, { method: 'DELETE' }), ...refresh })
  const toggle = useMutation({
    mutationFn: (r: HostRoom) => apiFetch(`/rooms/${r.id}`, { method: 'PATCH', json: { status: r.status === 'active' ? 'inactive' : 'active' } }),
    ...refresh,
  })

  return (
    <div>
      <PageTitle
        actions={
          <Link
            to={`/host/rooms/new${homestayId ? `?homestayId=${homestayId}` : ''}`}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-navy-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-navy-700"
          >
            <Plus aria-hidden className="size-4" />
            Thêm phòng
          </Link>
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
        onChange={(v) => setParam('view', v)}
      />
      {error && <PageAlert>{error}</PageAlert>}

      {view === 'homestays' ? (
        <>
          <QueryStatus query={homestays} />
          {homestays.data && homestays.data.data.length === 0 && (
            <p className="text-muted">Bạn chưa có homestay nào. Bạn có thể nhờ trợ lý ảo tạo homestay mới.</p>
          )}
          {homestays.data && homestays.data.data.length > 0 && (
            <Card className="p-0!">
              <ul className="divide-y divide-mist-100">
                {homestays.data.data.map((h) => (
                  <HomestayRow key={h.id} h={h} />
                ))}
              </ul>
            </Card>
          )}
        </>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Input
              type="search"
              aria-label="Tìm phòng"
              placeholder="Tìm theo tên phòng"
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="col-span-2 lg:col-span-1"
            />
            <Select aria-label="Homestay" value={homestayId} onChange={(e) => setParam('homestayId', e.target.value)} className="col-span-2 lg:col-span-1">
              <option value="">Tất cả homestay</option>
              {homestays.data?.data.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </Select>
            <Select aria-label="Loại phòng" value={roomType} onChange={(e) => setParam('roomType', e.target.value)}>
              <option value="">Mọi loại phòng</option>
              {Object.keys(ROOM_TYPE_LABELS).map((t) => (
                <option key={t} value={t}>
                  {roomTypeLabel(t)}
                </option>
              ))}
            </Select>
            <Select aria-label="Sắp xếp" value={sort} onChange={(e) => setParam('sort', e.target.value)}>
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>

          <QueryStatus query={rooms} />
          {rooms.data && rooms.data.data.length === 0 && <Card className="py-10 text-center text-muted">Không có phòng nào phù hợp.</Card>}
          {rooms.data && rooms.data.data.length > 0 && (
            <Card className="p-0!">
              <ul className="divide-y divide-mist-100">
                {rooms.data.data.map((r) => (
                  <RoomRow
                    key={r.id}
                    room={r}
                    busy={remove.isPending || toggle.isPending}
                    onToggle={() => toggle.mutate(r)}
                    onRemove={() => window.confirm(`Xóa phòng "${r.name}"?`) && remove.mutate(r.id)}
                  />
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
