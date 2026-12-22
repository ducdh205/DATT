import { CalendarHeart, Search } from 'lucide-react'
import { Fragment, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import DucAvatar from '../../chat/DucAvatar'
import { useDuc } from '../../chat/DucContext'
import { cx } from '../../lib/cx'
import { searchHref } from '../../lib/filters'
import { PROVINCES, addDays, formatDayMonth, todayVn } from '../../lib/format'
import GuestStepper from '../home/GuestStepper'
import { LAST_DATE, checkOutFor, nextWeekend, stayProblem } from '../../lib/stay'
import { DateInput } from '../ui'
import Eyebrow from './Eyebrow'
import HeroVideo from './HeroVideo'

const HEADLINE = 'Ở như người bản địa'

const delay = (ms: number) => ({ '--reveal-delay': `${ms}ms` }) as CSSProperties

/** One field of the bar: two columns on phones (`wide` takes both), a single row from sm up. */
function Slot({ label, htmlFor, wide, children }: { label: string; htmlFor: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={cx('flex min-w-0 flex-1 flex-col border-b border-white/25 px-4 py-2.5 sm:border-r sm:border-b-0 sm:py-2', wide && 'col-span-2')}>
      <label htmlFor={htmlFor} className="text-xs font-medium text-white/80">
        {label}
      </label>
      <div className="flex min-h-7 items-center *:w-full">{children}</div>
    </div>
  )
}

// White text on the glass bar. The province list opens light (white options, ink text).
const field = 'w-full bg-transparent text-base sm:text-sm font-medium text-white placeholder:text-white/60 focus:outline-none [&>option]:bg-white [&>option]:text-ink'

/** Landing hero: full-bleed looping film, tagline and the search bar (place, dates, guests). Đức is the secondary way in. */
export default function HeroSearch() {
  const navigate = useNavigate()
  const { setOpen } = useDuc()
  const [province, setProvince] = useState('')
  const [checkIn, setCheckIn] = useState('')
  const [checkOut, setCheckOut] = useState('')
  const [guests, setGuests] = useState('')
  const [error, setError] = useState<string | null>(null)

  const weekend = nextWeekend()

  function changeDates(nextIn: string, nextOut: string) {
    setCheckIn(nextIn)
    setCheckOut(nextOut)
    setError(null)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const p = stayProblem(checkIn, checkOut)
    setError(p)
    if (!p) navigate(searchHref({ province, checkIn, checkOut, guests }))
  }

  return (
    <section className="relative isolate flex min-h-[92vh] items-center overflow-hidden bg-navy-900 pt-32 pb-20 sm:pt-24">
      <HeroVideo />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-navy-900/45 via-navy-900/35 to-navy-900/85" />
      {/* Keeps the text readable over the busy scenes. */}
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-navy-900/65 via-navy-900/30 to-transparent" />
      <div aria-hidden className="pointer-events-none absolute inset-x-6 top-24 bottom-6 hidden border border-white/30 sm:block" />
      <div className="mx-auto w-full max-w-6xl px-4 py-12 text-white sm:px-10">
        <div className="rise-in" style={delay(0)}>
          <Eyebrow light align="left">
            Homestay chọn lọc · Việt Nam
          </Eyebrow>
        </div>
        <h1 className="mt-5 font-display text-4xl leading-[1.05] sm:text-6xl">
          {HEADLINE.split(' ').map((word, i) => (
            <Fragment key={word}>
              {i > 0 && ' '}
              <span className="rise-in inline-block" style={delay(60 + i * 80)}>
                {word}
              </span>
            </Fragment>
          ))}
        </h1>
        <p className="rise-in mt-4 max-w-2xl text-lg text-balance text-mist-100/90" style={delay(300)}>
          Tám điểm đến, từ cao nguyên đá Hà Giang đến đảo ngọc Phú Quốc.
        </p>

        <form
          onSubmit={submit}
          aria-label="Tìm homestay"
          noValidate
          className="rise-in mt-9 grid max-w-4xl grid-cols-2 rounded-2xl border border-white/35 bg-navy-900/35 p-2 shadow-2xl shadow-navy-900/30 backdrop-blur-md sm:flex sm:items-stretch"
          style={delay(400)}
        >
          <Slot label="Đi đâu?" htmlFor="hero-province" wide>
            <select id="hero-province" value={province} onChange={(e) => setProvince(e.target.value)} className={cx(field, '-ml-1')}>
              <option value="">Mọi điểm đến</option>
              {PROVINCES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </Slot>
          <Slot label="Nhận phòng" htmlFor="hero-checkin">
            <DateInput bare id="hero-checkin" min={todayVn()} max={LAST_DATE} value={checkIn} onChange={(e) => changeDates(e.target.value, checkOutFor(e.target.value, checkOut))} className={field} />
          </Slot>
          <Slot label="Trả phòng" htmlFor="hero-checkout">
            <DateInput bare id="hero-checkout" min={addDays(checkIn || todayVn(), 1)} max={LAST_DATE} value={checkOut} onChange={(e) => changeDates(checkIn, e.target.value)} className={field} />
          </Slot>
          <Slot label="Số khách" htmlFor="hero-guests" wide>
            <GuestStepper light id="hero-guests" value={guests} onChange={setGuests} />
          </Slot>
          <div className="col-span-2 p-1 pt-2 sm:pt-1 sm:pl-2">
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

        <div className="rise-in mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 text-sm" style={delay(500)}>
          <button
            type="button"
            aria-pressed={checkIn === weekend.checkIn && checkOut === weekend.checkOut}
            onClick={() => changeDates(weekend.checkIn, weekend.checkOut)}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/40 bg-navy-900/35 px-3.5 py-1.5 font-medium text-white backdrop-blur-md transition-colors hover:bg-white/20 aria-pressed:bg-white aria-pressed:text-navy-900"
          >
            <CalendarHeart aria-hidden className="size-4" strokeWidth={1.8} />
            Cuối tuần này · {formatDayMonth(weekend.checkIn)} – {formatDayMonth(weekend.checkOut)}
          </button>
          <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-2 text-mist-100 underline-offset-4 hover:underline">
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
