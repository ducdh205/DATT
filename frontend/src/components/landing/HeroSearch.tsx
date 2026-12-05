import { Search } from 'lucide-react'
import { useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import DucAvatar from '../../chat/DucAvatar'
import { useDuc } from '../../chat/DucContext'
import { HERO_IMAGE } from '../../lib/destinations'
import { searchHref } from '../../lib/filters'
import { PROVINCES, todayVn } from '../../lib/format'

const delay = (ms: number) => ({ '--reveal-delay': `${ms}ms` }) as CSSProperties

function Slot({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col px-3 py-2">
      <label htmlFor={htmlFor} className="text-[11px] font-semibold uppercase tracking-wide text-faint">
        {label}
      </label>
      {children}
    </div>
  )
}

const field = 'w-full bg-transparent text-sm font-medium text-ink focus:outline-none'

/** Landing hero: full-bleed photo, tagline and the search bar (place, dates, guests). Đức is the secondary way in. */
export default function HeroSearch() {
  const navigate = useNavigate()
  const { setOpen } = useDuc()
  const [province, setProvince] = useState('')
  const [checkIn, setCheckIn] = useState('')
  const [checkOut, setCheckOut] = useState('')
  const [guests, setGuests] = useState('')
  const [error, setError] = useState<string | null>(null)

  /** What the search API would reject, as a message; null when the search can go. */
  function problem(): string | null {
    if (!!checkIn !== !!checkOut) return 'Chọn cả ngày nhận và ngày trả phòng.'
    if (checkIn && checkIn < todayVn()) return 'Ngày nhận phòng không được trước hôm nay.'
    if (checkIn && checkOut <= checkIn) return 'Ngày trả phòng phải sau ngày nhận phòng.'
    const g = Number(guests)
    if (guests && (!Number.isInteger(g) || g < 1 || g > 50)) return 'Số khách từ 1 đến 50.'
    return null
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const p = problem()
    setError(p)
    if (!p) navigate(searchHref({ province, checkIn, checkOut, guests }))
  }

  return (
    <section className="relative isolate flex min-h-[88vh] items-center overflow-hidden bg-navy-900">
      <img src={HERO_IMAGE} alt="" aria-hidden className="ken-burns absolute inset-0 -z-10 size-full object-cover" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-navy-900/30 via-navy-900/45 to-navy-900/90" />
      <div className="mx-auto w-full max-w-6xl px-4 py-20 text-white">
        <h1 className="rise-in font-display text-4xl leading-tight sm:text-6xl" style={delay(0)}>
          Ở như người bản địa
        </h1>
        <p className="rise-in mt-3 max-w-xl text-lg text-mist-100/90" style={delay(120)}>
          Homestay chọn lọc tại 8 điểm đến, từ Hà Giang đến Phú Quốc
        </p>

        <form
          onSubmit={submit}
          aria-label="Tìm homestay"
          noValidate
          className="rise-in mt-8 flex max-w-4xl flex-col divide-y divide-line rounded-2xl bg-white p-2 shadow-2xl shadow-navy-900/30 sm:flex-row sm:items-center sm:divide-x sm:divide-y-0"
          style={delay(240)}
        >
          <Slot label="Đi đâu?" htmlFor="hero-province">
            <select id="hero-province" value={province} onChange={(e) => setProvince(e.target.value)} className={field}>
              <option value="">Mọi điểm đến</option>
              {PROVINCES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </Slot>
          <Slot label="Nhận phòng" htmlFor="hero-checkin">
            <input id="hero-checkin" type="date" min={todayVn()} value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className={field} />
          </Slot>
          <Slot label="Trả phòng" htmlFor="hero-checkout">
            <input id="hero-checkout" type="date" min={checkIn || todayVn()} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} className={field} />
          </Slot>
          <Slot label="Số khách" htmlFor="hero-guests">
            <input id="hero-guests" type="number" min={1} max={50} placeholder="2" value={guests} onChange={(e) => setGuests(e.target.value)} className={field} />
          </Slot>
          <div className="p-1 sm:pl-2">
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-ocean-500 px-6 py-3 font-semibold text-white transition-colors hover:bg-navy-700"
            >
              <Search aria-hidden className="size-4" strokeWidth={1.8} />
              Tìm
            </button>
          </div>
        </form>
        {error && (
          <p role="alert" className="mt-2 text-sm font-medium text-white">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rise-in mt-4 inline-flex items-center gap-2 text-sm text-mist-100 underline-offset-4 hover:underline"
          style={delay(360)}
        >
          <DucAvatar decorative size={24} />
          hoặc hỏi Đức bằng lời của bạn
        </button>
      </div>
    </section>
  )
}
