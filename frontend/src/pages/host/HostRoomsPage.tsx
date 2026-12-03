import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import RoomForm, { type RoomInput } from '../../components/RoomForm'
import { Alert, Badge, Button, Card, PageTitle } from '../../components/ui'
import { apiFetch, errorMessage } from '../../lib/api'
import { formatVnd } from '../../lib/format'
import type { Homestay, Room } from '../../lib/types'

const HOMESTAY_STATUS: Record<string, { label: string; tone: 'emerald' | 'amber' | 'slate' }> = {
  published: { label: 'Đang hiển thị', tone: 'emerald' },
  pending_review: { label: 'Chờ duyệt', tone: 'amber' },
  hidden: { label: 'Đã ẩn', tone: 'slate' },
}

type Editing = { homestayId: number; room?: Room } | null

export default function HostRoomsPage() {
  const qc = useQueryClient()
  const [editing, setEditing] = useState<Editing>(null)
  const [error, setError] = useState<string | null>(null)
  const homestays = useQuery({ queryKey: ['host', 'homestays'], queryFn: () => apiFetch<Homestay[]>('/host/homestays') })

  const done = {
    onSuccess: () => {
      setError(null)
      setEditing(null)
      qc.invalidateQueries({ queryKey: ['host', 'homestays'] })
    },
    onError: (e: unknown) => setError(errorMessage(e)),
  }
  const save = useMutation({
    mutationFn: ({ homestayId, room, input }: { homestayId: number; room?: Room; input: RoomInput }) =>
      room
        ? apiFetch<Room>(`/rooms/${room.id}`, { method: 'PATCH', json: input })
        : apiFetch<Room>(`/homestays/${homestayId}/rooms`, { method: 'POST', json: input }),
    ...done,
  })
  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/rooms/${id}`, { method: 'DELETE' }),
    ...done,
  })

  return (
    <div>
      <PageTitle>Homestay và phòng của tôi</PageTitle>
      {error && (
        <div className="mb-4">
          <Alert>{error}</Alert>
        </div>
      )}
      {homestays.isLoading && <p className="text-slate-500">Đang tải...</p>}
      {homestays.isError && <Alert>{errorMessage(homestays.error)}</Alert>}
      {homestays.data && homestays.data.data.length === 0 && (
        <p className="text-slate-600">Bạn chưa có homestay nào. Bạn có thể nhờ trợ lý ảo tạo homestay mới.</p>
      )}
      <div className="space-y-6">
        {homestays.data?.data.map((h) => {
          const st = HOMESTAY_STATUS[h.status] ?? { label: h.status, tone: 'slate' as const }
          return (
            <Card key={h.id}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-semibold">
                    <Link to={`/homestays/${h.id}`} className="hover:text-teal-800 hover:underline">
                      {h.name}
                    </Link>
                    <Badge tone={st.tone}>{st.label}</Badge>
                  </h2>
                  <p className="text-sm text-slate-500">
                    {h.province} · {h.address}
                  </p>
                </div>
                <Button variant="secondary" onClick={() => setEditing({ homestayId: h.id })}>
                  Thêm phòng
                </Button>
              </div>
              {editing?.homestayId === h.id && !editing.room && (
                <div className="mb-4 rounded-lg border border-slate-200 p-3">
                  <RoomForm busy={save.isPending} onCancel={() => setEditing(null)} onSubmit={(input) => save.mutate({ homestayId: h.id, input })} />
                </div>
              )}
              <ul className="divide-y divide-slate-100">
                {(h.rooms ?? []).map((r) => (
                  <li key={r.id} className="py-3">
                    {editing?.room?.id === r.id ? (
                      <RoomForm room={r} busy={save.isPending} onCancel={() => setEditing(null)} onSubmit={(input) => save.mutate({ homestayId: h.id, room: r, input })} />
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="text-sm">
                          <p className="font-medium">
                            {r.name} {r.status === 'inactive' && <Badge>Tạm ngưng</Badge>}
                          </p>
                          <p className="text-slate-600">
                            {r.roomType} · {r.capacity} khách · {formatVnd(r.pricePerNight)}/đêm
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <Button variant="ghost" onClick={() => setEditing({ homestayId: h.id, room: r })}>
                            Sửa
                          </Button>
                          <Button
                            variant="ghost"
                            disabled={remove.isPending}
                            onClick={() => window.confirm(`Xóa phòng "${r.name}"?`) && remove.mutate(r.id)}
                          >
                            Xóa
                          </Button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
                {(h.rooms ?? []).length === 0 && <li className="py-3 text-sm text-slate-500">Chưa có phòng.</li>}
              </ul>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
