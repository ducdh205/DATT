import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import RoomForm, { type RoomInput } from '../../components/RoomForm'
import NoHomestay from '../../components/host/NoHomestay'
import RoomPhotos from '../../components/host/RoomPhotos'
import { Card, Field, PageAlert, PageTitle, QueryStatus, Select } from '../../components/ui'
import { apiFetch, errorMessage } from '../../lib/api'
import { queryKeys } from '../../lib/queryKeys'
import type { Homestay, Room } from '../../lib/types'
import { HOMESTAY_CREATED } from './HostHomestayEditPage'

const CREATED = 'created'

/** /host/rooms/new (pick homestay, fill the form; photos come after saving) and /host/rooms/:id (form + photos). */
export default function HostRoomEditPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const qc = useQueryClient()
  const roomId = id ? Number(id) : null
  const [homestayId, setHomestayId] = useState(params.get('homestayId') ?? '')
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const room = useQuery({
    queryKey: queryKeys.hostRoom(roomId),
    queryFn: () => apiFetch<Room>(`/rooms/${roomId}`),
    enabled: roomId !== null,
  })
  const homestays = useQuery({
    queryKey: queryKeys.hostHomestays,
    queryFn: () => apiFetch<Homestay[]>('/host/homestays'),
    enabled: roomId === null,
  })

  const save = useMutation({
    mutationFn: (input: RoomInput) =>
      roomId
        ? apiFetch<Room>(`/rooms/${roomId}`, { method: 'PATCH', json: input })
        : apiFetch<Room>(`/homestays/${homestayId}/rooms`, { method: 'POST', json: input }),
    onSuccess: ({ data }) => {
      setError(null)
      qc.invalidateQueries({ queryKey: queryKeys.allHost })
      if (roomId) {
        setSaved(true)
        window.scrollTo({ top: 0, behavior: 'smooth' })
      } else navigate(`/host/rooms/${data.id}`, { replace: true, state: CREATED })
    },
    onError: (e) => {
      setSaved(false)
      setError(errorMessage(e))
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
  })

  const r = room.data?.data
  const hasNoHomestay = homestays.data?.data.length === 0
  return (
    <div className={roomId ? undefined : 'max-w-4xl'}>
      <Link to="/host/rooms" className="mb-3 inline-block text-sm text-muted hover:text-navy-900">
        ← Danh sách phòng
      </Link>
      <PageTitle>{roomId ? (r?.name ?? 'Sửa phòng') : 'Thêm phòng'}</PageTitle>
      {location.state === CREATED && !saved && !error && <PageAlert tone="success">Đã tạo phòng — giờ bạn có thể thêm ảnh.</PageAlert>}
      {location.state === HOMESTAY_CREATED && !error && (
        <PageAlert tone="success">Đã gửi homestay cho quản trị viên duyệt. Bạn thêm phòng và ảnh luôn nhé, thiếu phòng hoặc ảnh dễ bị từ chối.</PageAlert>
      )}
      {saved && !error && <PageAlert tone="success">Đã lưu thay đổi.</PageAlert>}
      {error && <PageAlert>{error}</PageAlert>}

      {hasNoHomestay && <NoHomestay />}
      {roomId === null && !hasNoHomestay && (
        <Card className="space-y-4">
          <Field label="Homestay">
            <Select value={homestayId} onChange={(e) => setHomestayId(e.target.value)}>
              <option value="">Chọn homestay</option>
              {homestays.data?.data.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </Select>
          </Field>
          <RoomForm
            busy={save.isPending}
            onCancel={() => navigate('/host/rooms')}
            onSubmit={(input) => (homestayId ? save.mutate(input) : setError('Hãy chọn homestay cho phòng mới'))}
          />
        </Card>
      )}

      {roomId !== null && (
        <>
          <QueryStatus query={room} />
          {r && (
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <Card>
                <RoomForm key={r.id} room={r} busy={save.isPending} onCancel={() => navigate('/host/rooms')} onSubmit={(input) => save.mutate(input)} />
              </Card>
              <Card>
                <RoomPhotos roomId={r.id} images={r.images ?? []} />
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  )
}
