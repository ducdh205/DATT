import { Minus, Plus, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { addDays, todayVn } from '../../lib/format'
import { withCheckIn, type Stay } from '../detail/stayUrl'
import { DateInput } from '../ui'

const slotLabel = 'block text-[11px] font-semibold uppercase tracking-wide text-faint'
const field = 'w-full bg-transparent text-sm font-medium text-ink focus:outline-none'

function DateSlot({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block px-3 py-2">
      <span className={slotLabel}>{label}</span>
      {children}
    </label>
  )
}

function StepButton({ icon: Icon, label, disabled, onClick }: { icon: LucideIcon; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-9 items-center justify-center rounded-full border border-silver-200 text-navy-900 hover:bg-mist-100 disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Icon aria-hidden className="size-4" strokeWidth={2} />
    </button>
  )
}

type Props = { stay: Stay; guests: number; capacity: number; onChange: (stay: Stay) => void }

/** Ô chọn ngày nhận, ngày trả và số khách. */
export default function StayPicker({ stay, guests, capacity, onChange }: Props) {
  // Người dùng xóa ngày thì bỏ qua, giữ kỳ ở đã chọn để còn tính giá.
  function changeCheckIn(day: string) {
    if (day) onChange(withCheckIn(stay, day))
  }
  function changeCheckOut(day: string) {
    if (day) onChange({ ...stay, checkOut: day })
  }

  return (
    <div className="overflow-hidden rounded-xl border border-silver-200">
      <div className="grid grid-cols-2 divide-x divide-silver-200">
        <DateSlot label="Nhận phòng">
          <DateInput bare required aria-label="Nhận phòng" min={todayVn()} value={stay.checkIn} onChange={(e) => changeCheckIn(e.target.value)} className={field} />
        </DateSlot>
        <DateSlot label="Trả phòng">
          <DateInput bare required aria-label="Trả phòng" min={addDays(stay.checkIn || todayVn(), 1)} value={stay.checkOut} onChange={(e) => changeCheckOut(e.target.value)} className={field} />
        </DateSlot>
      </div>
      <div role="group" aria-label="Số khách" className="flex items-center justify-between border-t border-silver-200 px-3 py-2">
        <div>
          <span className={slotLabel}>Số khách</span>
          <span className="text-xs text-muted">tối đa {capacity}</span>
        </div>
        <div className="flex items-center gap-2">
          <StepButton icon={Minus} label="Bớt khách" disabled={guests <= 1} onClick={() => onChange({ ...stay, guests: guests - 1 })} />
          <output className="w-6 text-center font-semibold tabular-nums text-ink">{guests}</output>
          <StepButton icon={Plus} label="Thêm khách" disabled={guests >= capacity} onClick={() => onChange({ ...stay, guests: guests + 1 })} />
        </div>
      </div>
    </div>
  )
}
