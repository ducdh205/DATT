import { Check } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cx } from '../../lib/cx'
import type { Homestay } from '../../lib/types'
import { Card } from '../ui'

type Step = { text: string; done: boolean; to?: string; action?: string }

function stepsFor(homestay: Homestay): Step[] {
  const rooms = homestay.rooms ?? []
  const allHavePhotos = rooms.length > 0 && rooms.every((room) => (room.images?.length ?? 0) > 0)
  return [
    { text: 'Tạo homestay', done: true },
    { text: 'Thêm phòng và giá', done: rooms.length > 0, to: `/host/rooms/new?homestayId=${homestay.id}`, action: 'Thêm phòng' },
    { text: 'Thêm ảnh cho mọi phòng', done: allHavePhotos, to: `/host/rooms?homestayId=${homestay.id}`, action: 'Thêm ảnh' },
    { text: 'Quản trị viên duyệt, rồi khách tìm thấy và đặt được', done: false },
  ]
}

/** Homestay đầu tiên đang chờ duyệt: chủ nhà mới còn phải làm gì để có khách. */
export default function HostSteps({ homestay }: { homestay: Homestay }) {
  const steps = stepsFor(homestay)
  const current = steps.findIndex((step) => !step.done)
  return (
    <Card className="p-6!">
      <h2 className="text-lg font-semibold text-navy-900">Còn vài bước để “{homestay.name}” đón khách</h2>
      <ol className="mt-4 space-y-3 text-sm">
        {steps.map((step, i) => (
          <li key={step.text} className="flex flex-wrap items-center gap-3">
            <span
              aria-hidden
              className={cx('grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold', step.done ? 'bg-emerald-600 text-white' : 'bg-mist-100 text-navy-900')}
            >
              {step.done ? <Check className="size-4" /> : i + 1}
            </span>
            <span className={cx(step.done && 'text-muted', i === current && 'font-semibold text-navy-900')}>
              {step.text}
              {step.done && <span className="sr-only"> (đã xong)</span>}
            </span>
            {!step.done && step.to && (
              <Link to={step.to} className="font-semibold text-ocean-500 hover:underline">
                {step.action}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </Card>
  )
}
