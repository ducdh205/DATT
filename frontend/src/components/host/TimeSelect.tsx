import { Select } from '../ui'

/** Mỗi nửa giờ, "00:00" tới "23:30". Không dùng ô giờ có sẵn của trình duyệt vì có máy hiện AM/PM. */
const HALF_HOURS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)

/** Khoảng giờ máy chủ chấp nhận cho nhận phòng và trả phòng. */
const RANGES = {
  checkIn: { from: '08:00', to: '22:00' },
  checkOut: { from: '06:00', to: '18:00' },
}

type Props = { kind: keyof typeof RANGES; value: string; onChange: (value: string) => void; className?: string }

export default function TimeSelect({ kind, value, onChange, className }: Props) {
  const { from, to } = RANGES[kind]
  const allowed = HALF_HOURS.filter((time) => time >= from && time <= to)
  const options = allowed.includes(value) ? allowed : [value, ...allowed] // giờ cũ ngoài khoảng vẫn phải hiện đúng
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} className={className}>
      {options.map((time) => (
        <option key={time}>{time}</option>
      ))}
    </Select>
  )
}
