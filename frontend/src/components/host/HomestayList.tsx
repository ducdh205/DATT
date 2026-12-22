import type { UseQueryResult } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import type { Homestay } from '../../lib/types'
import { Badge, Card, QueryStatus } from '../ui'
import HomestayTimes from './HomestayTimes'
import NoHomestay from './NoHomestay'

const STATUS: Record<string, { label: string; tone: 'emerald' | 'amber' | 'rose' | 'slate' }> = {
  published: { label: 'Đang hiển thị', tone: 'emerald' },
  pending_review: { label: 'Chờ duyệt', tone: 'amber' },
  rejected: { label: 'Bị từ chối', tone: 'rose' },
  hidden: { label: 'Đã ẩn', tone: 'slate' },
}

function HomestayRow({ homestay }: { homestay: Homestay }) {
  const status = STATUS[homestay.status] ?? { label: homestay.status, tone: 'slate' as const }
  const editLabel = homestay.status === 'rejected' ? 'Sửa và gửi duyệt lại' : 'Sửa'
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-3 sm:px-4">
      <div>
        <h2 className="flex flex-wrap items-center gap-2 font-semibold text-navy-900">
          <Link to={`/homestays/${homestay.id}`} className="hover:underline">
            {homestay.name}
          </Link>
          <Badge tone={status.tone}>{status.label}</Badge>
        </h2>
        {homestay.adminHiddenReason && <p className="mt-1 text-sm font-medium text-rose-700">Bị admin ẩn: {homestay.adminHiddenReason}</p>}
        {homestay.rejectReason && <p className="mt-1 text-sm font-medium text-rose-700">Lý do từ chối: {homestay.rejectReason}</p>}
        <p className="text-sm text-muted">
          {homestay.province} · {homestay.address}
        </p>
        <Link
          to={`/host/homestays/${homestay.id}`}
          aria-label={`${editLabel} ${homestay.name}`}
          className="mt-1 inline-block text-sm font-semibold text-ocean-500 hover:underline"
        >
          {editLabel}
        </Link>
      </div>
      <HomestayTimes homestay={homestay} />
    </li>
  )
}

/** Tab "Homestay & giờ nhận trả". */
export default function HomestayList({ query }: { query: UseQueryResult<{ data: Homestay[] }> }) {
  const homestays = query.data?.data
  return (
    <>
      <QueryStatus query={query} />
      {homestays?.length === 0 && <NoHomestay />}
      {homestays && homestays.length > 0 && (
        <Card className="p-0!">
          <ul className="divide-y divide-mist-100">
            {homestays.map((homestay) => (
              <HomestayRow key={homestay.id} homestay={homestay} />
            ))}
          </ul>
        </Card>
      )}
    </>
  )
}
