import { Minus, Plus } from 'lucide-react'
import { cx } from '../../lib/cx'

const MAX_GUESTS = 50

/** Guest count with − and + buttons; typing works too. An empty value means "any". The first + gives 2, the usual party. */
export default function GuestStepper({ id, value, onChange, light = false }: { id?: string; value: string; onChange: (v: string) => void; light?: boolean }) {
  const n = Number(value) || 0
  const set = (v: number) => onChange(v < 1 ? '' : String(Math.min(v, MAX_GUESTS)))
  const button = cx(
    'flex size-7 shrink-0 items-center justify-center rounded-full border transition-colors disabled:opacity-40',
    light ? 'border-white/50 text-white hover:bg-white/20' : 'border-silver-200 text-navy-900 hover:bg-mist-100',
  )
  return (
    <span className="flex items-center gap-1.5">
      <input
        id={id}
        aria-label="Số khách"
        inputMode="numeric"
        placeholder="Bất kỳ"
        value={value}
        onChange={(e) => set(Number(e.target.value.replace(/\D/g, '')))}
        className={cx('w-full min-w-0 bg-transparent text-base sm:text-sm font-medium focus:outline-none', light ? 'text-white placeholder:text-white/70' : 'text-ink placeholder:text-faint')}
      />
      <button type="button" aria-label="Bớt khách" disabled={n === 0} onClick={() => set(n - 1)} className={button}>
        <Minus aria-hidden className="size-3.5" strokeWidth={2} />
      </button>
      <button type="button" aria-label="Thêm khách" disabled={n >= MAX_GUESTS} onClick={() => set(n === 0 ? 2 : n + 1)} className={button}>
        <Plus aria-hidden className="size-3.5" strokeWidth={2} />
      </button>
    </span>
  )
}
