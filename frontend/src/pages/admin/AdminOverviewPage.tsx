import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { adminStatsQuery } from '../../components/admin/AdminLayout'
import { Card, PageTitle, QueryStatus } from '../../components/ui'
import { formatVnd } from '../../lib/format'
import type { AdminStats } from '../../lib/types'

function Tile({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <Card>
      <section>
        <h2 className="text-sm text-muted">{label}</h2>
        <p className="mt-1 font-display text-3xl font-bold text-navy-900">{value}</p>
        {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
      </section>
    </Card>
  )
}

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/** Single series → no legend; one hue; bars anchored to the baseline with rounded tops; hover title per bar. */
function BookingsChart({ days }: { days: AdminStats['bookingsByDay'] }) {
  const max = Math.max(1, ...days.map((d) => d.count))
  return (
    <Card>
      <h2 className="font-semibold text-navy-900">Đơn mới 30 ngày gần nhất</h2>
      <div className="mt-4 flex h-40 items-end gap-0.5 border-b border-line" role="img" aria-label="Biểu đồ số đơn mới theo ngày">
        {days.map((d) => (
          <div key={d.date} className="group flex h-full flex-1 items-end" data-testid="day-bar" title={`${ddmm(d.date)}: ${d.count} đơn`}>
            <div
              className="w-full rounded-t-[4px] bg-ocean-500 transition-colors group-hover:bg-navy-700"
              style={{ height: d.count ? `${(d.count / max) * 100}%` : '0' }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-faint">
        <span>{days[0] && ddmm(days[0].date)}</span>
        <span>{days.length > 0 && ddmm(days[days.length - 1].date)}</span>
      </div>
      <table className="sr-only">
        <caption>Số đơn mới theo ngày</caption>
        <tbody>
          {days.map((d) => (
            <tr key={d.date}>
              <th scope="row">{ddmm(d.date)}</th>
              <td>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

export default function AdminOverviewPage() {
  const q = useQuery(adminStatsQuery)
  const s = q.data?.data

  return (
    <div>
      <PageTitle>Tổng quan hệ thống</PageTitle>
      <QueryStatus query={q} />
      {s && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Tile
              label="Người dùng"
              value={s.users.guests + s.users.hosts}
              hint={`${s.users.guests} khách · ${s.users.hosts} chủ nhà · ${s.users.locked} bị khóa`}
            />
            <Tile label="Homestay đang đăng" value={s.publishedHomestays} />
            <Tile label="Đơn tháng này" value={s.bookingsThisMonth} />
            <Tile label="Doanh thu tháng này" value={formatVnd(s.revenueThisMonth)} hint="Đơn đã xác nhận, đang ở, hoàn thành" />
          </div>
          {s.pendingApprovals > 0 && (
            <Link to="/admin/approvals" className="inline-block rounded-xl bg-mist-100 px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-mist-300">
              {s.pendingApprovals} yêu cầu chờ duyệt →
            </Link>
          )}
          <BookingsChart days={s.bookingsByDay} />
        </div>
      )}
    </div>
  )
}
