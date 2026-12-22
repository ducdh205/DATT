import { Select } from '../ui'

/** Mỗi nửa giờ, "00:00" tới "23:30". Không dùng ô giờ có sẵn của trình duyệt vì có máy hiện AM/PM. */
const HALF_HOURS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)

type Props = { value: string; onChange: (value: string) => void; className?: string }

export default function TimeSelect({ value, onChange, className }: Props) {
  const options = HALF_HOURS.includes(value) ? HALF_HOURS : [value, ...HALF_HOURS]
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} className={className}>
      {options.map((time) => (
        <option key={time}>{time}</option>
      ))}
    </Select>
  )
}
