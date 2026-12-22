import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ImageOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import HomestayTimes from '../../components/host/HomestayTimes'
import { Badge, Button, Card, Input, PageAlert, PageTitle, QueryStatus, Select } from '../../components/ui'
import { apiFetch, errorMessage } from '../../lib/api'
import { formatVnd } from '../../lib/format'
import { ROOM_TYPE_LABELS, roomTypeLabel } from '../../components/RoomForm'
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

function Tile({ label, value }: { label: string; value?: number }) {
  return (
    <Card className="flex-1">
      <p className="text-sm text-muted">{label}</p>
      <p className="font-display text-3xl font-bold text-navy-900">{value ?? '–'}</p>
    </Card>
  )
}

function Cover({ room }: { room: HostRoom }) {
  return room.coverImage ? (
    <img src={room.coverImage} alt={room.name} className="size-12 rounded-lg object-cover" />
  ) : (
    <span className="flex size-12 items-center justify-center rounded-lg bg-mist-100 text-muted" title="Chưa có ảnh">
      <ImageOff aria-hidden className="size-5" />
    </span>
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

export default function HostRoomsPage() {
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [text, setText] = useState(params.get('q') ?? '')
  const q = useDebounced(text.trim(), 300)
  const [error, setError] = useState<string | null>(null)

  const homestayId = params.get('homestayId') ?? ''
  const status = params.get('status') ?? ''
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
  if (status) query.set('status', status)
  if (roomType) query.set('roomType', roomType)

  const rooms = useQuery({
    queryKey: ['host', 'rooms', query.toString()],
    queryFn: () => apiFetch<HostRoom[]>(`/host/rooms?${query}`),
  })
  const homestays = useQuery({ queryKey: ['host', 'homestays'], queryFn: () => apiFetch<Homestay[]>('/host/homestays') })
  const summary = (rooms.data?.meta as { summary?: RoomSummary } | undefined)?.summary

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/rooms/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setError(null)
      qc.invalidateQueries({ queryKey: ['host'] })
    },
    onError: (e) => setError(errorMessage(e)),
  })

  return (
    <div>
      <PageTitle
        actions={
          <Link
            to={`/host/rooms/new${homestayId ? `?homestayId=${homestayId}` : ''}`}
            className="inline-flex items-center justify-center rounded-xl bg-navy-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-navy-700"
          >
            Thêm phòng
          </Link>
        }
      >
        Phòng
      </PageTitle>
      {error && <PageAlert>{error}</PageAlert>}

      <div className="mb-6 flex flex-wrap gap-4">
        <Tile label="Tổng số phòng" value={summary?.total} />
        <Tile label="Đang mở" value={summary?.active} />
        <Tile label="Tạm ngưng" value={summary?.inactive} />
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Input type="search" aria-label="Tìm phòng" placeholder="Tìm theo tên phòng" value={text} onChange={(e) => setText(e.target.value)} />
        <Select aria-label="Homestay" value={homestayId} onChange={(e) => setParam('homestayId', e.target.value)}>
          <option value="">Tất cả homestay</option>
          {homestays.data?.data.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Trạng thái" value={status} onChange={(e) => setParam('status', e.target.value)}>
          <option value="">Mọi trạng thái</option>
          <option value="active">Đang mở</option>
          <option value="inactive">Tạm ngưng</option>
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
      {rooms.data && rooms.data.data.length === 0 && <p className="text-muted">Không có phòng nào phù hợp.</p>}
      {rooms.data && rooms.data.data.length > 0 && (
        <Card className="p-0">
          <table className="w-full text-left text-sm">
            <thead className="hidden border-b border-line text-muted md:table-header-group">
              <tr>
                <th className="p-3 font-medium">Ảnh</th>
                <th className="p-3 font-medium">Tên phòng</th>
                <th className="p-3 font-medium">Homestay</th>
                <th className="p-3 font-medium">Loại</th>
                <th className="p-3 font-medium">Sức chứa</th>
                <th className="p-3 font-medium">Giá/đêm</th>
                <th className="p-3 font-medium">Trạng thái</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-mist-100">
              {rooms.data.data.map((r) => (
                <tr key={r.id} className="flex flex-wrap items-center gap-x-3 p-3 md:table-row md:p-0">
                  <td className="md:p-3">
                    <Cover room={r} />
                  </td>
                  <td className="min-w-0 flex-1 basis-40 font-medium md:p-3">{r.name}</td>
                  <td className="text-muted md:p-3">{r.homestay.name}</td>
                  <td className="text-muted md:p-3">{roomTypeLabel(r.roomType)}</td>
                  <td className="text-muted md:p-3">{r.capacity} khách</td>
                  <td className="font-semibold text-navy-900 md:p-3">{formatVnd(r.pricePerNight)}</td>
                  <td className="md:p-3">
                    {r.status === 'active' ? <Badge tone="emerald">Đang mở</Badge> : <Badge>Tạm ngưng</Badge>}
                  </td>
                  <td className="ml-auto md:p-3">
                    <div className="flex justify-end gap-1">
                      <Link to={`/host/rooms/${r.id}`} className="rounded-xl border border-silver-200 px-3 py-1.5 font-semibold text-navy-900 hover:bg-mist-100">
                        Sửa
                      </Link>
                      <Button
                        variant="ghost"
                        disabled={remove.isPending}
                        onClick={() => window.confirm(`Xóa phòng "${r.name}"?`) && remove.mutate(r.id)}
                      >
                        Xóa
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <h2 className="mb-3 mt-10 font-display text-2xl font-bold text-navy-900">Homestay của tôi</h2>
      <QueryStatus query={homestays} />
      {homestays.data && homestays.data.data.length === 0 && (
        <p className="text-muted">Bạn chưa có homestay nào. Bạn có thể nhờ trợ lý ảo tạo homestay mới.</p>
      )}
      <div className="space-y-3">
        {homestays.data?.data.map((h) => {
          const st = HOMESTAY_STATUS[h.status] ?? { label: h.status, tone: 'slate' as const }
          return (
            <Card key={h.id} className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h3 className="flex items-center gap-2 font-semibold">
                  <Link to={`/homestays/${h.id}`} className="hover:underline">
                    {h.name}
                  </Link>
                  <Badge tone={st.tone}>{st.label}</Badge>
                </h3>
                {h.adminHiddenReason && <p className="mt-1 text-sm font-medium text-rose-700">Bị admin ẩn: {h.adminHiddenReason}</p>}
                <p className="text-sm text-muted">
                  {h.province} · {h.address}
                </p>
              </div>
              <HomestayTimes homestay={h} />
            </Card>
          )
        })}
      </div>
    </div>
  )
}
