import { formatVnd } from '../../lib/format'
import type { HostStats } from '../../lib/types'
import { Card } from '../ui'

/** Homestay nào thu được bao nhiêu, nhiều tiền đứng trước. */
export default function HomestayRevenue({ rows }: { rows: HostStats['byHomestay'] }) {
  return (
    <Card>
      <h2 className="font-semibold text-navy-900">Từng homestay</h2>
      <table aria-label="Doanh thu từng homestay" className="mt-2 w-full text-sm tabular-nums">
        <thead>
          <tr className="border-b border-line text-right text-xs text-muted [&>th]:py-2 [&>th]:pl-4 [&>th]:font-medium">
            <th className="pl-0! text-left">Homestay</th>
            <th className="max-sm:hidden">Số đơn</th>
            <th className="max-sm:hidden">Khách đã đến ở</th>
            <th className="max-sm:hidden">Chưa nhận phòng</th>
            <th>Tổng</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-line text-right last:border-b-0 [&>td]:py-2.5 [&>td]:pl-4">
              <td className="pl-0! text-left font-medium text-ink">
                {row.name}
                <p className="text-xs font-normal text-muted sm:hidden">
                  {row.bookings} đơn
                  {row.upcomingRevenue > 0 && `, chưa nhận phòng ${formatVnd(row.upcomingRevenue)}`}
                </p>
              </td>
              <td className="max-sm:hidden">{row.bookings}</td>
              <td className="whitespace-nowrap max-sm:hidden">{formatVnd(row.revenue - row.upcomingRevenue)}</td>
              <td className="whitespace-nowrap max-sm:hidden">{formatVnd(row.upcomingRevenue)}</td>
              <td className="whitespace-nowrap font-semibold text-navy-900">{formatVnd(row.revenue)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}
