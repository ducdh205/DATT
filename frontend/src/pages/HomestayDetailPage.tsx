import { useQuery } from '@tanstack/react-query'
import { BedDouble, CalendarClock, Check, Maximize, MapPin, ScrollText, ShieldCheck, Star, Users } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import BookingForm from '../components/BookingForm'
import Gallery from '../components/Gallery'
import SafeImage from '../components/SafeImage'
import { Alert, Badge, Button, Card } from '../components/ui'
import { apiFetch, errorMessage } from '../lib/api'
import { AMENITY_LABELS, POLICY_LABELS, formatRating, formatVnd, roomAmenityCodes } from '../lib/format'
import { galleryImages } from '../lib/gallery'
import type { Homestay } from '../lib/types'
import { cx } from '../lib/cx'

function InfoBlock({ icon: Icon, title, children }: { icon: typeof ScrollText; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-mist-100 text-navy-900">
        <Icon aria-hidden className="size-5" strokeWidth={1.8} />
      </span>
      <div>
        <h3 className="font-semibold text-ink">{title}</h3>
        <div className="text-sm leading-relaxed text-muted">{children}</div>
      </div>
    </div>
  )
}

export default function HomestayDetailPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const { hash } = useLocation()
  const { user } = useAuth()
  const [picked, setPicked] = useState<number | null>(null)
  const homestay = useQuery({ queryKey: ['homestay', id], queryFn: () => apiFetch<Homestay>(`/homestays/${id}`) })

  if (homestay.isLoading) return <p className="text-muted">Đang tải...</p>
  if (homestay.isError) return <Alert>{errorMessage(homestay.error)}</Alert>
  const h = homestay.data!.data
  const rooms = (h.rooms ?? []).filter((r) => r.status === 'active')
  const fromLink = Number(hash.match(/^#room-(\d+)$/)?.[1])
  const selected = rooms.find((r) => r.id === (picked ?? fromLink)) ?? rooms[0]

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-bold text-navy-900 sm:text-4xl">{h.name}</h1>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
          <span className="flex items-center gap-1">
            <Star aria-hidden className="size-4 fill-ocean-500 text-ocean-500" strokeWidth={1.8} />
            {h.rating != null && (h.reviewCount ?? 0) > 0 ? (
              <>
                <b className="text-ink">{formatRating(h.rating)}</b> ({h.reviewCount} đánh giá)
              </>
            ) : (
              <b className="text-ink">Mới</b>
            )}
          </span>
          <span className="flex items-center gap-1">
            <MapPin aria-hidden className="size-4" strokeWidth={1.8} />
            {h.province}
            {h.district ? ` · ${h.district}` : ''} · {h.address}
          </span>
        </p>
      </div>

      <Gallery images={galleryImages(rooms)} name={h.name} />

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-2">
          <section>
            <h2 className="mb-2 font-display text-2xl font-bold text-navy-900">Giới thiệu</h2>
            <p className="whitespace-pre-line leading-relaxed text-ink">{h.description}</p>
          </section>

          <section className="grid gap-5 rounded-2xl border border-line bg-white p-5 sm:grid-cols-2">
            <InfoBlock icon={CalendarClock} title="Giờ nhận/trả phòng">
              Nhận phòng từ {h.checkInTime ?? '14:00'}, trả phòng trước {h.checkOutTime ?? '12:00'}
            </InfoBlock>
            <InfoBlock icon={ShieldCheck} title="Chính sách hủy">
              {POLICY_LABELS[h.cancellationPolicy] ?? h.cancellationPolicy}
            </InfoBlock>
            <div className="sm:col-span-2">
              <InfoBlock icon={ScrollText} title="Nội quy">
                <p className="whitespace-pre-line">{h.houseRules}</p>
              </InfoBlock>
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-navy-900">Phòng ({rooms.length})</h2>
            {rooms.map((r) => {
              const cover = [...(r.images ?? [])].sort((a, b) => a.sortOrder - b.sortOrder)[0]?.url
              const isSelected = selected?.id === r.id
              return (
                <div
                  key={r.id}
                  id={`room-${r.id}`}
                  className={cx('flex flex-col gap-4 overflow-hidden rounded-2xl border bg-white sm:flex-row', isSelected ? 'border-ocean-500 ring-2 ring-ocean-500/20' : 'border-line')}
                >
                  <SafeImage src={cover} alt={r.name} className="h-44 sm:h-auto sm:w-56 sm:shrink-0" />
                  <div className="flex flex-1 flex-col gap-2 p-4 sm:pl-0">
                    <h3 className="font-semibold text-ink">{r.name}</h3>
                    <p className="flex flex-wrap gap-3 text-sm text-muted">
                      <span className="flex items-center gap-1">
                        <BedDouble aria-hidden className="size-4" strokeWidth={1.8} />
                        {r.roomType}
                      </span>
                      <span className="flex items-center gap-1">
                        <Users aria-hidden className="size-4" strokeWidth={1.8} />
                        tối đa {r.capacity} khách
                      </span>
                      {r.areaM2 ? (
                        <span className="flex items-center gap-1">
                          <Maximize aria-hidden className="size-4" strokeWidth={1.8} />
                          {Number(r.areaM2)} m²
                        </span>
                      ) : null}
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {roomAmenityCodes(r).map((a) => (
                        <Badge key={a}>{AMENITY_LABELS[a] ?? a}</Badge>
                      ))}
                    </div>
                    <p className="line-clamp-3 text-sm text-muted">{r.description}</p>
                    <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-2">
                      <p>
                        <span className="text-lg font-bold text-navy-900">{formatVnd(r.pricePerNight)}</span>
                        <span className="text-xs text-muted"> / đêm{r.weekendPrice ? ` · cuối tuần ${formatVnd(r.weekendPrice)}` : ''}</span>
                      </p>
                      {isSelected ? (
                        <span className="flex items-center gap-1 text-sm font-semibold text-ocean-500">
                          <Check aria-hidden className="size-4" strokeWidth={1.8} /> Đang chọn
                        </span>
                      ) : (
                        <Button variant="secondary" onClick={() => setPicked(r.id)}>
                          Chọn phòng này
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </section>
        </div>

        <aside>
          <Card className="space-y-4 p-5 lg:sticky lg:top-24">
            {selected ? (
              <>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-faint">Đặt phòng</p>
                  <p className="font-semibold text-ink">{selected.name}</p>
                  <p>
                    <span className="text-2xl font-bold text-navy-900">{formatVnd(selected.pricePerNight)}</span>
                    <span className="text-sm text-muted"> / đêm</span>
                  </p>
                </div>
                {user?.role === 'guest' ? (
                  <BookingForm
                    key={selected.id}
                    room={selected}
                    initialCheckIn={params.get('checkIn') ?? undefined}
                    initialCheckOut={params.get('checkOut') ?? undefined}
                  />
                ) : user ? (
                  <p className="text-sm text-muted">Chỉ tài khoản khách mới đặt phòng được.</p>
                ) : (
                  <p className="text-sm text-muted">
                    <Link to={`/login?next=/homestays/${h.id}`} className="font-semibold text-ocean-500 hover:underline">
                      Đăng nhập
                    </Link>{' '}
                    để đặt phòng.
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-muted">Homestay này chưa có phòng đang mở.</p>
            )}
          </Card>
        </aside>
      </div>
    </div>
  )
}
