import { useQuery } from '@tanstack/react-query'
import { CalendarCheck, CheckCircle2, ClipboardCheck, Home, MessageSquareWarning, Star, UserX, Users, Wallet, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { adminStatsQuery } from '../../components/admin/AdminLayout'
import BookingsChart from '../../components/admin/BookingsChart'
import RevenueNotes from '../../components/admin/RevenueNotes'
import { useAdminCount } from '../../components/admin/useAdmin'
import { PageTitle, QueryStatus } from '../../components/ui'
import { cx } from '../../lib/cx'
import { addDays, formatVnd, todayVn } from '../../lib/format'
import type { AdminStats } from '../../lib/types'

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
        <span className={cx('block font-display text-xl font-bold leading-none', busy ? 'text-rose-700' : 'text-faint')}>{count ?? '…'}</span>
        <span className="mt-1 block text-xs leading-tight text-muted">{label}</span>
      </span>
    </Link>
  )
}

/** A headline number that opens the list behind it. */
function Tile({ to, label, value, hint, icon: Icon }: { to: string; label: string; value: string; hint: string; icon: LucideIcon }) {
  return (
    <Link
      to={to}
      className="rounded-2xl border border-line bg-white p-4 shadow-[0_4px_20px_-8px_rgba(11,42,91,0.12)] transition-colors hover:border-mist-300"
    >
      <section>
        <div className="flex items-center gap-2 text-muted">
          <Icon aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
          <h2 className="text-sm leading-tight">{label}</h2>
        </div>
        <p className="mt-1 font-display text-lg font-bold text-navy-900 sm:text-2xl">{value}</p>
        <p className="mt-1 text-xs text-muted">{hint}</p>
      </section>
    </Link>
  )
}

/** Số trên mỗi ô phải bằng số dòng của danh sách mở ra khi bấm vào ô đó. */
function Tiles({ s }: { s: AdminStats }) {
  const newBookings = (days: number) => s.bookingsByDay.slice(-days).reduce((n, d) => n + d.count, 0)
  const today = todayVn()
  const monthStart = `${today.slice(0, 7)}-01`
  const monthEnd = addDays(`${addDays(monthStart, 31).slice(0, 7)}-01`, -1)
  const month = `from=${monthStart}&to=${monthEnd}`
  const { guests, hosts, admins, locked } = s.users
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile
          to="/admin/users"
          icon={Users}
          label="Người dùng"
          value={(guests + hosts + admins).toLocaleString('vi-VN')}
          hint={`${guests} khách · ${hosts} chủ nhà · ${admins} admin${locked ? ` · ${locked} bị khóa` : ''}`}
        />
        <Tile to="/admin/homestays?state=published" icon={Home} label="Homestay" value={s.publishedHomestays.toLocaleString('vi-VN')} hint="Khách đang tìm thấy" />
        <Tile
          to={`/admin/bookings?dateBy=createdAt&${month}`}
          icon={CalendarCheck}
          label="Đơn mới tháng này"
          value={s.bookingsThisMonth.toLocaleString('vi-VN')}
          hint={`Hôm nay ${newBookings(1)} · 7 ngày qua ${newBookings(7)}`}
        />
        <Tile
          to={`/admin/bookings?stage=stayed&${month}`}
          icon={Wallet}
          label="Doanh thu tháng này"
          value={formatVnd(s.revenueThisMonth.stayed)}
          hint="Đơn khách đã đến ở, theo ngày nhận phòng"
        />
      </div>
      <RevenueNotes revenue={s.revenueThisMonth} today={today} monthStart={monthStart} monthEnd={monthEnd} />
    </div>
  )
}

export default function AdminOverviewPage() {
  const q = useQuery(adminStatsQuery)
  const s = q.data?.data
  const pendingBookings = useAdminCount('bookings', 'status=pending')
  const lockedHostBookings = useAdminCount('bookings', 'lockedHost=true') ?? 0
  const lowReviews = useAdminCount('reviews', 'rating=1&visibility=visible')
  const badChats = useAdminCount('chat-logs', 'feedback=-1')

  return (
    <div>
      <PageTitle>Tổng quan</PageTitle>
      <QueryStatus query={q} />
      {s && (
        <div className="space-y-6">
          <section aria-label="Cần xử lý">
            <h2 className="mb-2 text-sm font-semibold text-navy-900">Cần xử lý</h2>
            <div className="grid grid-cols-2 gap-3 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
              <Todo to="/admin/approvals" icon={ClipboardCheck} label="yêu cầu chờ duyệt" count={s.pendingApprovals} />
              <Todo to="/admin/bookings?status=pending" icon={CalendarCheck} label="đơn chờ xác nhận" count={pendingBookings} />
              {lockedHostBookings > 0 && (
                <Todo to="/admin/bookings?lockedHost=true" icon={UserX} label="đơn của chủ nhà bị khóa" count={lockedHostBookings} />
              )}
              <Todo to="/admin/reviews?rating=1&visibility=visible" icon={Star} label="đánh giá 1★" count={lowReviews} />
              <Todo to="/admin/chat-logs?feedback=-1" icon={MessageSquareWarning} label="câu trả lời bị 👎" count={badChats} />
            </div>
          </section>
          <Tiles s={s} />
          <BookingsChart days={s.bookingsByDay} />
        </div>
      )}
    </div>
  )
}
