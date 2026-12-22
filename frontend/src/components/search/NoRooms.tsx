import { Sparkles, X } from 'lucide-react'
import DucAvatar from '../../chat/DucAvatar'
import { useDuc } from '../../chat/DucContext'
import type { RoomFilters } from '../../lib/filters'
import { AMENITY_LABELS, formatDate } from '../../lib/format'
import { Button } from '../ui'

/** Viết bộ lọc thành câu để nhờ Đức tìm giúp. */
function describeFilters(f: RoomFilters): string {
  const parts: string[] = []
  if (f.province) parts.push(`ở ${f.province}`)
  if (f.guests) parts.push(`cho ${f.guests} khách`)
  if (f.checkIn && f.checkOut) parts.push(`từ ${formatDate(f.checkIn)} đến ${formatDate(f.checkOut)}`)
  if (f.maxPrice) parts.push(`dưới ${Number(f.maxPrice).toLocaleString('vi-VN')}đ/đêm`)
  if (f.amenities?.length) parts.push(`có ${f.amenities.map((code) => AMENITY_LABELS[code] ?? code).join(', ')}`)
  return `Tìm giúp mình homestay ${parts.join(', ')}`.trim()
}

type Props = { filters: RoomFilters; hasFilters: boolean; onClear: () => void }

/** Hiện khi không có phòng nào phù hợp. */
export default function NoRooms({ filters, hasFilters, onClear }: Props) {
  const { ask } = useDuc()
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl border border-line bg-white px-6 py-12 text-center">
      <DucAvatar mood="sorry" size={88} testId="duc-empty" />
      <p className="font-display text-xl font-bold text-navy-900">Chưa có phòng phù hợp</p>
      <p className="max-w-md text-sm text-muted">Bỏ bớt điều kiện, hoặc để Đức gợi ý ngày, nơi khác.</p>
      <div className="flex flex-wrap justify-center gap-2">
        {hasFilters && (
          <Button variant="secondary" onClick={onClear}>
            <X aria-hidden className="size-4" strokeWidth={1.8} />
            Xoá bộ lọc
          </Button>
        )}
        <Button onClick={() => ask(describeFilters(filters))}>
          <Sparkles aria-hidden className="size-4" strokeWidth={1.8} />
          Nhờ Đức tìm giúp
        </Button>
      </div>
    </div>
  )
}
