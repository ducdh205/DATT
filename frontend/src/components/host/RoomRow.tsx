import { ImageOff, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cx } from '../../lib/cx'
import { formatVnd, roomTypeLabel } from '../../lib/format'
import type { HostRoom } from '../../lib/types'
import { Button } from '../ui'

function Cover({ room }: { room: HostRoom }) {
  if (room.coverImage) {
    return <img src={room.coverImage} alt={room.name} loading="lazy" className="size-14 shrink-0 rounded-lg object-cover" />
  }
  return (
    <span className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-mist-100 text-muted" title="Chưa có ảnh">
      <ImageOff aria-hidden className="size-5" />
    </span>
  )
}

/** Công tắc mở phòng cho khách đặt hoặc tạm ngưng. Bấm lại là đổi về, nên không cần hỏi lại. */
function OpenSwitch({ room, busy, onToggle }: { room: HostRoom; busy: boolean; onToggle: () => void }) {
  const on = room.status === 'active'
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`Nhận khách: ${room.name}`}
      disabled={busy}
      onClick={onToggle}
      className="inline-flex items-center gap-2 text-sm disabled:opacity-50 md:w-32"
    >
      <span className={cx('flex h-5 w-9 items-center rounded-full p-0.5 transition-colors', on ? 'bg-emerald-600' : 'bg-silver-200')}>
        <span className={cx('size-4 rounded-full bg-white shadow-sm transition-transform', on && 'translate-x-4')} />
      </span>
      <span className={on ? 'text-ink' : 'text-muted'}>{on ? 'Đang mở' : 'Tạm ngưng'}</span>
    </button>
  )
}

type Props = { room: HostRoom; busy: boolean; onToggle: () => void; onRemove: () => void }

/** Một phòng trong danh sách của chủ nhà: ảnh, tên, giá, công tắc mở và các nút. */
export default function RoomRow({ room, busy, onToggle, onRemove }: Props) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 text-sm sm:px-4 md:gap-x-8">
      <div className={cx('flex min-w-0 flex-1 basis-full items-center gap-3 md:basis-0', room.status === 'inactive' && 'opacity-60')}>
        <Cover room={room} />
        <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0">
            <Link to={`/host/rooms/${room.id}`} className="font-semibold text-navy-900 hover:underline">
              {room.name}
            </Link>
            <p className="text-muted">
              {room.homestay.name} · {roomTypeLabel(room.roomType)} · {room.capacity} khách
            </p>
          </div>
          <div className="flex shrink-0 items-baseline gap-2 sm:block sm:text-right">
            <p className="font-semibold text-navy-900">{formatVnd(room.pricePerNight)}</p>
            {room.weekendPrice ? <p className="text-xs text-muted">T6–T7 {formatVnd(room.weekendPrice)}</p> : null}
          </div>
        </div>
      </div>
      <OpenSwitch room={room} busy={busy} onToggle={onToggle} />
      <div className="ml-auto flex gap-1">
        <Link to={`/host/rooms/${room.id}`} className="rounded-xl border border-silver-200 px-3 py-1.5 font-semibold text-navy-900 hover:bg-mist-100">
          Sửa
        </Link>
        <Button variant="ghost" className="px-2.5 text-muted hover:text-rose-700" aria-label={`Xóa ${room.name}`} title="Xóa phòng" disabled={busy} onClick={onRemove}>
          <Trash2 aria-hidden className="size-4" />
        </Button>
      </div>
    </li>
  )
}
