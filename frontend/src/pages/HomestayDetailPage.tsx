import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import BookingForm from '../components/BookingForm'
import { Alert, Badge, Button, Card } from '../components/ui'
import { apiFetch, errorMessage } from '../lib/api'
import { AMENITY_LABELS, POLICY_LABELS, formatVnd } from '../lib/format'
import type { AmenityCode, Homestay, Room } from '../lib/types'

function amenityCodes(r: Room): AmenityCode[] {
  return (r.amenities ?? []).map((a) => (typeof a === 'string' ? a : a.code))
}

export default function HomestayDetailPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const { user } = useAuth()
  const [openRoom, setOpenRoom] = useState<number | null>(null)
  const homestay = useQuery({ queryKey: ['homestay', id], queryFn: () => apiFetch<Homestay>(`/homestays/${id}`) })

  if (homestay.isLoading) return <p className="text-slate-500">Đang tải...</p>
  if (homestay.isError) return <Alert>{errorMessage(homestay.error)}</Alert>
  const h = homestay.data!.data
  const rooms = (h.rooms ?? []).filter((r) => r.status === 'active')

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-slate-500">
          {h.province}
          {h.district ? ` · ${h.district}` : ''} · {h.address}
        </p>
        <h1 className="text-3xl font-semibold text-slate-900">{h.name}</h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <h2 className="mb-2 font-semibold">Giới thiệu</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{h.description}</p>
          </Card>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">Phòng ({rooms.length})</h2>
            {rooms.map((r) => (
              <Card key={r.id}>
                <div id={`room-${r.id}`} className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">{r.name}</h3>
                    <p className="text-sm text-slate-600">
                      {r.roomType} · tối đa {r.capacity} khách{r.areaM2 ? ` · ${Number(r.areaM2)} m²` : ''}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {amenityCodes(r).map((a) => (
                        <Badge key={a}>{AMENITY_LABELS[a] ?? a}</Badge>
                      ))}
                    </div>
                    <p className="mt-2 text-sm text-slate-700">{r.description}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-semibold text-teal-800">{formatVnd(r.pricePerNight)}</p>
                    <p className="text-xs text-slate-500">/ đêm{r.weekendPrice ? ` · cuối tuần ${formatVnd(r.weekendPrice)}` : ''}</p>
                    {user?.role === 'guest' && openRoom !== r.id && (
                      <Button className="mt-2" onClick={() => setOpenRoom(r.id)}>
                        Đặt phòng này
                      </Button>
                    )}
                  </div>
                </div>
                {openRoom === r.id && (
                  <div className="mt-4 border-t border-slate-100 pt-4">
                    <BookingForm room={r} initialCheckIn={params.get('checkIn') ?? undefined} initialCheckOut={params.get('checkOut') ?? undefined} />
                  </div>
                )}
              </Card>
            ))}
            {!user && (
              <p className="text-sm text-slate-600">
                <Link to={`/login?next=/homestays/${h.id}`} className="font-medium text-teal-700 hover:underline">
                  Đăng nhập
                </Link>{' '}
                để đặt phòng.
              </p>
            )}
          </section>
        </div>

        <aside className="space-y-4">
          <Card>
            <h2 className="mb-2 font-semibold">Nội quy</h2>
            <p className="whitespace-pre-line text-sm text-slate-700">{h.houseRules}</p>
            {(h.checkInTime || h.checkOutTime) && (
              <p className="mt-2 text-sm text-slate-600">
                Nhận phòng từ {h.checkInTime ?? '14:00'}, trả phòng trước {h.checkOutTime ?? '12:00'}
              </p>
            )}
          </Card>
          <Card>
            <h2 className="mb-2 font-semibold">Chính sách hủy</h2>
            <p className="text-sm text-slate-700">{POLICY_LABELS[h.cancellationPolicy] ?? h.cancellationPolicy}</p>
          </Card>
        </aside>
      </div>
    </div>
  )
}
