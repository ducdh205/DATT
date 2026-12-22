import { Link } from 'react-router-dom'
import { addDays, formatVnd } from '../../lib/format'
import type { AdminStats } from '../../lib/types'

type Props = { revenue: AdminStats['revenueThisMonth']; today: string; monthStart: string; monthEnd: string }

/** Tiền chưa tính vào doanh thu tháng này và vì sao, mỗi khoản mở ra đúng các đơn của khoản đó. */
export default function RevenueNotes({ revenue, today, monthStart, monthEnd }: Props) {
  const notes = [
    { amount: revenue.upcoming, label: 'đơn đã xác nhận, khách chưa đến', from: today, to: monthEnd },
    { amount: revenue.unclosed, label: 'đơn quá ngày mà chủ nhà chưa báo khách có đến không', from: monthStart, to: addDays(today, -1) },
  ].filter((note) => note.amount > 0)
  if (notes.length === 0) return null
  return (
    <div className="text-sm text-muted">
      <p>Chưa tính vào doanh thu tháng này:</p>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {notes.map((note) => (
          <li key={note.label}>
            <Link to={`/admin/bookings?status=confirmed&from=${note.from}&to=${note.to}`} className="hover:underline">
              <span className="font-semibold text-navy-900">{formatVnd(note.amount)}</span> từ {note.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
