import { Search } from 'lucide-react'
import { useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import DucAvatar from '../../chat/DucAvatar'
import { useDuc } from '../../chat/DucContext'
import { HERO_IMAGE } from '../../lib/destinations'
import { searchHref } from '../../lib/filters'
import { PROVINCES, todayVn } from '../../lib/format'
import Eyebrow from './Eyebrow'

const delay = (ms: number) => ({ '--reveal-delay': `${ms}ms` }) as CSSProperties

function Slot({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col px-4 py-2">
      <label htmlFor={htmlFor} className="text-[10px] font-semibold uppercase tracking-[0.2em] text-mist-300">
        {label}
      </label>
      {children}
    </div>
  )
}

// White text on the glass bar. The province list opens light (white options, ink text); only the date pickers
// use the dark colour scheme so their calendar icons turn white.
const field = 'w-full bg-transparent text-sm font-medium text-white placeholder:text-white/60 focus:outline-none [&>option]:bg-white [&>option]:text-ink'
const dateField = `${field} [color-scheme:dark]`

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
    <section className="relative isolate flex min-h-[92vh] items-center overflow-hidden bg-navy-900 pt-32 pb-20 sm:pt-24">
      <img src={HERO_IMAGE} alt="" aria-hidden className="ken-burns absolute inset-0 -z-10 size-full object-cover" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-navy-900/45 via-navy-900/35 to-navy-900/85" />
      <div aria-hidden className="pointer-events-none absolute inset-x-6 top-24 bottom-6 hidden border border-white/30 sm:block" />
      <div className="mx-auto w-full max-w-6xl px-4 py-12 text-white sm:px-10">
        <div className="rise-in" style={delay(0)}>
          <Eyebrow light align="left">
            Homestay chọn lọc · Việt Nam
          </Eyebrow>
        </div>
        <h1 className="rise-in mt-5 font-display text-4xl leading-[1.05] sm:text-6xl" style={delay(60)}>
          Ở như người bản địa
        </h1>
        <p className="rise-in mt-4 max-w-xl text-lg text-mist-100/90" style={delay(120)}>
          Tám điểm đến, từ cao nguyên đá Hà Giang đến đảo ngọc Phú Quốc.
        </p>

        <form
          onSubmit={submit}
          aria-label="Tìm homestay"
          noValidate
          className="rise-in mt-9 flex max-w-4xl flex-col divide-y divide-white/25 rounded-2xl border border-white/35 bg-white/15 p-2 shadow-2xl shadow-navy-900/30 backdrop-blur-md sm:flex-row sm:items-stretch sm:divide-x sm:divide-y-0"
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
            <input id="hero-checkin" type="date" min={todayVn()} value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className={dateField} />
          </Slot>
          <Slot label="Trả phòng" htmlFor="hero-checkout">
            <input id="hero-checkout" type="date" min={checkIn || todayVn()} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} className={dateField} />
          </Slot>
          <Slot label="Số khách" htmlFor="hero-guests">
            <input id="hero-guests" type="number" min={1} max={50} placeholder="2" value={guests} onChange={(e) => setGuests(e.target.value)} className={field} />
          </Slot>
          <div className="p-1 sm:pl-2">
            <button
              type="submit"
              className="flex h-full w-full items-center justify-center gap-2 rounded-xl bg-white px-7 py-3 font-semibold text-navy-900 transition-colors hover:bg-mist-100"
            >
              <Search aria-hidden className="size-4" strokeWidth={1.8} />
              Tìm phòng
            </button>
          </div>
        </form>
        {error && (
          <p role="alert" className="mt-3 inline-block rounded-lg bg-navy-900/70 px-3 py-1.5 text-sm font-medium text-white">
            {error}
          </p>
        )}

        <div>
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
      </div>
      <span aria-hidden className="absolute bottom-10 left-1/2 hidden -translate-x-1/2 text-[11px] uppercase tracking-[0.3em] text-white/80 sm:block">
        Cuộn xuống ↓
      </span>
    </section>
  )
}
