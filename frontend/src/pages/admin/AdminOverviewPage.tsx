import { useQuery } from '@tanstack/react-query'
import { CalendarCheck, CheckCircle2, ClipboardCheck, Home, MessageSquareWarning, Star, Users, Wallet, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { adminStatsQuery } from '../../components/admin/AdminLayout'
import { Card, PageTitle, QueryStatus } from '../../components/ui'
import { apiFetch } from '../../lib/api'
import { cx } from '../../lib/cx'
import { formatDayMonth, formatVnd } from '../../lib/format'
import type { AdminStats } from '../../lib/types'

/** How many rows an admin list has for `query` (one-row request, read from meta.total). */
function useCount(resource: string, query: string) {
  const q = useQuery({
    queryKey: ['admin', resource, 'count', query],
    queryFn: () => apiFetch<unknown[]>(`/admin/${resource}?limit=1&${query}`),
  })
  return q.data?.meta?.total
}

/** One "to do" chip: rose when there is something to handle, a quiet check mark when there isn't. */
function Todo({ to, icon: Icon, label, count }: { to: string; icon: LucideIcon; label: string; count?: number }) {
  const busy = (count ?? 0) > 0
  return (
    <Link
      to={to}
      className={cx(
        'flex items-center gap-3 rounded-2xl border p-3 transition-colors',
        busy ? 'border-rose-200 bg-rose-50 hover:bg-rose-100' : 'border-line bg-white hover:bg-mist-100',
      )}
    >
      <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl', busy ? 'bg-rose-600 text-white' : 'bg-mist-100 text-muted')}>
        {busy ? <Icon aria-hidden className="size-4" /> : <CheckCircle2 aria-hidden className="size-4" />}
      </span>
      <span className="min-w-0">
        <span className={cx('block font-display text-xl font-bold leading-none tabular-nums', busy ? 'text-rose-700' : 'text-faint')}>{count ?? '…'}</span>
        <span className="mt-1 block text-xs leading-tight text-muted">{label}</span>
      </span>
    </Link>
  )
}

function Tile({ label, value, hint, icon: Icon }: { label: string; value: ReactNode; hint?: string; icon: LucideIcon }) {
  return (
    <Card>
      <section>
        <div className="flex items-center gap-2 text-muted">
          <Icon aria-hidden className="size-4" strokeWidth={1.8} />
          <h2 className="text-sm leading-tight">{label}</h2>
        </div>
        <p className="mt-1 font-display text-lg font-bold sm:text-2xl tabular-nums text-navy-900">{value}</p>
        {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
      </section>
    </Card>
  )
}

/** Single series → no legend; one hue; bars anchored to the baseline with rounded tops; hover title per bar. */
function BookingsChart({ days }: { days: AdminStats['bookingsByDay'] }) {
  const max = Math.max(1, ...days.map((d) => d.count))
  const total = days.reduce((n, d) => n + d.count, 0)
  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="font-semibold text-navy-900">Đơn mới 30 ngày</h2>
        <p className="text-sm text-muted">
          <span className="font-semibold tabular-nums text-navy-900">{total.toLocaleString('vi-VN')}</span> đơn · cao nhất{' '}
          <span className="tabular-nums">{max}</span>/ngày
        </p>
      </div>
      <div className="mt-4 flex h-40 items-end gap-0.5 border-b border-line" role="img" aria-label="Biểu đồ số đơn mới theo ngày">
        {days.map((d) => (
          <div key={d.date} className="group flex h-full flex-1 items-end" data-testid="day-bar" title={`${formatDayMonth(d.date)}: ${d.count} đơn`}>
            <div
              className="w-full rounded-t-[4px] bg-ocean-500 transition-colors group-hover:bg-navy-700"
              style={{ height: d.count ? `max(3px, ${(d.count / max) * 100}%)` : '0' }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-faint">
        <span>{days[0] && formatDayMonth(days[0].date)}</span>
        <span>{days.length > 0 && formatDayMonth(days[days.length - 1].date)}</span>
      </div>
      <table className="sr-only">
        <caption>Số đơn mới theo ngày</caption>
        <tbody>
          {days.map((d) => (
            <tr key={d.date}>
              <th scope="row">{formatDayMonth(d.date)}</th>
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
  const pendingBookings = useCount('bookings', 'status=pending')
  const lowReviews = useCount('reviews', 'rating=1&visibility=visible')
  const badChats = useCount('chat-logs', 'feedback=-1')

  return (
    <div>
      <PageTitle>Tổng quan</PageTitle>
      <QueryStatus query={q} />
      {s && (
        <div className="space-y-6">
          <section aria-label="Cần xử lý">
            <h2 className="mb-2 text-sm font-semibold text-navy-900">Cần xử lý</h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Todo to="/admin/approvals" icon={ClipboardCheck} label="yêu cầu chờ duyệt" count={s.pendingApprovals} />
              <Todo to="/admin/bookings?status=pending" icon={CalendarCheck} label="đơn chờ xác nhận" count={pendingBookings} />
              <Todo to="/admin/reviews?rating=1&visibility=visible" icon={Star} label="đánh giá 1★" count={lowReviews} />
              <Todo to="/admin/chat-logs?feedback=-1" icon={MessageSquareWarning} label="câu trả lời bị 👎" count={badChats} />
            </div>
          </section>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile
              icon={Users}
              label="Người dùng"
              value={s.users.guests + s.users.hosts}
              hint={`${s.users.guests} khách · ${s.users.hosts} chủ nhà · ${s.users.locked} bị khóa`}
            />
            <Tile icon={Home} label="Homestay" value={s.publishedHomestays} hint="đang đăng" />
            <Tile icon={CalendarCheck} label="Đơn tháng này" value={s.bookingsThisMonth.toLocaleString('vi-VN')} />
            <Tile icon={Wallet} label="Doanh thu tháng này" value={formatVnd(s.revenueThisMonth)} hint="Đơn đã xác nhận trở đi" />
          </div>
          <BookingsChart days={s.bookingsByDay} />
        </div>
      )}
    </div>
  )
}
