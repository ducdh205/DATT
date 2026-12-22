import { ChevronDown } from 'lucide-react'
import { Fragment, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ReasonDialog, type ReasonRequest } from '../../components/admin/Dialog'
import { AdminTable, SearchInput, Toast } from '../../components/admin/shared'
import { useAdminAction, useAdminList } from '../../components/admin/useAdmin'
import { Badge, Button, DateInput, PageAlert, PageTitle, Select } from '../../components/ui'
import { cx } from '../../lib/cx'
import { STATUS_LABELS, STATUS_TONES, addDays, formatDate, formatDateTime, formatDayMonth, formatVnd, nightsBetween, todayVn } from '../../lib/format'
import type { AdminBooking, BookingStatus } from '../../lib/types'

const CANCELLABLE: BookingStatus[] = ['pending', 'confirmed']
const NO_FILTERS = { q: '', status: '', from: '', to: '', lockedHost: '' }

/** One-click filters for the daily questions; each one replaces every other filter. */
const quickFilters = (today: string) => [
  { label: 'Nhận phòng hôm nay', set: { ...NO_FILTERS, from: today, to: today } },
  { label: '7 ngày tới', set: { ...NO_FILTERS, from: today, to: addDays(today, 6) } },
  { label: 'Chờ xác nhận', set: { ...NO_FILTERS, status: 'pending' } },
  { label: 'Đang ở', set: { ...NO_FILTERS, status: 'checked_in' } },
  { label: 'Chủ nhà bị khóa', set: { ...NO_FILTERS, lockedHost: 'true' } },
]

/** "Hôm nay" / "Ngày mai" beside a check-in that is close and still expected. */
function soonLabel(b: AdminBooking, today: string) {
  if (!CANCELLABLE.includes(b.status)) return null
  if (b.checkIn === today) return 'Hôm nay'
  return b.checkIn === addDays(today, 1) ? 'Ngày mai' : null
}

function Item({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={cx('min-w-0', wide && 'sm:col-span-2 xl:col-span-3')}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  )
}

/** Everything about one booking, under its row; fields without a value are left out. */
function Details({ b, onCancel, busy }: { b: AdminBooking; onCancel: () => void; busy: boolean }) {
  const { homestay } = b.room
  const userLink = (q: string, name: string) => (
    <Link to={`/admin/users?q=${encodeURIComponent(q)}`} className="font-medium hover:underline">
      {name}
    </Link>
  )
  return (
    <div className="bg-canvas text-sm max-lg:mt-2 max-lg:rounded-xl max-lg:p-3 lg:px-4 lg:py-4">
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
        <Item label="Khách">
          {userLink(b.guest.email, b.guest.name)}
          <p className="text-muted">{b.guest.email}</p>
          {b.guest.phone && (
            <a href={`tel:${b.guest.phone}`} className="text-ocean-500 hover:underline">
              {b.guest.phone}
            </a>
          )}
        </Item>
        <Item label="Homestay">
          <Link to={`/homestays/${homestay.id}`} className="font-medium hover:underline">
            {homestay.name}
          </Link>
          <p className="text-muted">{b.room.name}</p>
        </Item>
        <Item label="Chủ nhà">
          {userLink(homestay.host.name, homestay.host.name)}{' '}
          {homestay.host.status === 'locked' && <Badge tone="rose">Bị khóa</Badge>}
        </Item>
        <Item label="Ngày ở">
          {formatDate(b.checkIn)} → {formatDate(b.checkOut)}
        </Item>
        <Item label="Đặt lúc">{formatDateTime(b.createdAt)}</Item>
        {b.checkedInAt && <Item label="Đã nhận phòng">{formatDateTime(b.checkedInAt)}</Item>}
        {b.checkedOutAt && <Item label="Đã trả phòng">{formatDateTime(b.checkedOutAt)}</Item>}
        {b.note && <Item label="Ghi chú của khách" wide>{b.note}</Item>}
        {b.statusReason && <Item label="Lý do" wide>{b.statusReason}</Item>}
      </dl>
      {CANCELLABLE.includes(b.status) && (
        <Button variant="secondary" className="mt-4 text-rose-700" disabled={busy} onClick={onCancel}>
          Hủy đơn
        </Button>
      )}
    </div>
  )
}

export default function AdminBookingsPage() {
  const list = useAdminList<AdminBooking>('/admin/bookings', Object.keys(NO_FILTERS))
  const { filters, setFilters } = list
  const action = useAdminAction()
  const [ask, setAsk] = useState<ReasonRequest | null>(null)
  const [toggled, setToggled] = useState<{ id: number; open: boolean } | null>(null)
  const today = todayVn()
  const datesReversed = Boolean(filters.from && filters.to && filters.from > filters.to)

  const cancel = (b: AdminBooking) =>
    setAsk({
      title: `Hủy đơn ${b.code}`,
      about: (
        <>
          <p className="font-semibold text-ink">
            {b.guest.name} · {formatVnd(b.totalPrice)}
          </p>
          <p>
            {b.room.homestay.name}, {formatDate(b.checkIn)} → {formatDate(b.checkOut)}
          </p>
          <p className="mt-1">Khách sẽ thấy lý do. Không hoàn tác được.</p>
        </>
      ),
      confirm: 'Hủy đơn',
      reasons: ['Khách yêu cầu', 'Chủ nhà không đón được', 'Nghi ngờ gian lận'],
      onConfirm: (reason) => action.run(`/admin/bookings/${b.id}/cancel`, `Đã hủy đơn ${b.code}`, { reason }),
    })

  return (
    <div>
      <PageTitle>Đơn đặt</PageTitle>
      <div className="mb-3 grid gap-3 sm:grid-cols-[1fr_11rem] xl:grid-cols-[1fr_11rem_auto]">
        <SearchInput label="Tìm đơn" placeholder="Mã đơn, tên, SĐT hoặc email khách" value={filters.q} onSearch={(q) => setFilters({ q })} />
        <Select aria-label="Trạng thái" value={filters.status} onChange={(e) => setFilters({ status: e.target.value })}>
          <option value="">Mọi trạng thái</option>
          {Object.entries(STATUS_LABELS).map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </Select>
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-muted sm:col-span-2 xl:col-span-1">
          <span className="whitespace-nowrap max-sm:basis-full">Nhận phòng</span>
          <DateInput className="min-w-36 flex-1" aria-label="Nhận phòng từ" value={filters.from} onChange={(e) => setFilters({ from: e.target.value })} />
          <span>→</span>
          <DateInput className="min-w-36 flex-1" aria-label="đến" min={filters.from} value={filters.to} onChange={(e) => setFilters({ to: e.target.value })} />
        </div>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {quickFilters(today).map(({ label, set }) => {
          const active = Object.entries(set).every(([k, v]) => filters[k] === v)
          return (
            <button
              key={label}
              type="button"
              aria-pressed={active}
              onClick={() => setFilters(active ? NO_FILTERS : set)}
              className={cx(
                'rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                active ? 'border-navy-900 bg-navy-900 text-white' : 'border-silver-200 bg-white text-navy-900 hover:bg-mist-100',
              )}
            >
              {label}
            </button>
          )
        })}
      </div>
      {datesReversed && (
        <PageAlert>
          Ngày bắt đầu đang sau ngày kết thúc.{' '}
          <button type="button" className="font-semibold underline" onClick={() => setFilters({ from: filters.to, to: filters.from })}>
            Đổi lại
          </button>
        </PageAlert>
      )}

      <AdminTable list={list} unit="đơn" empty="Không có đơn nào phù hợp." headers={['Mã đơn', 'Khách', 'Homestay', 'Ngày ở', 'Tổng tiền', 'Trạng thái', '']}>
        {(bookings) =>
          bookings.map((b) => {
            // Looking up one code opens it straight away.
            const open = toggled?.id === b.id ? toggled.open : bookings.length === 1
            const soon = soonLabel(b, today)
            return (
              <Fragment key={b.id}>
                <tr className={cx('cursor-pointer hover:bg-mist-100/50', open && 'bg-canvas')} onClick={() => setToggled({ id: b.id, open: !open })}>
                  <td className="font-mono text-xs font-medium">{b.code}</td>
                  <td className="max-lg:order-2 max-lg:basis-full lg:max-w-44">
                    <p className="truncate">{b.guest.name}</p>
                    <p className="truncate text-xs text-muted" title={b.guest.email}>
                      {b.guest.email}
                    </p>
                  </td>
                  <td className="max-lg:order-3 max-lg:basis-full lg:max-w-52">
                    <p className="truncate" title={b.room.homestay.name}>
                      {b.room.homestay.name}
                    </p>
                    <p className="truncate text-xs text-muted" title={b.room.name}>
                      {b.room.name}
                    </p>
                  </td>
                  <td className="whitespace-nowrap tabular-nums max-lg:order-4">
                    {formatDayMonth(b.checkIn)} → {formatDate(b.checkOut)}
                    <p className="text-xs text-muted">
                      {soon && <span className="font-semibold text-amber-800">{soon} · </span>}
                      {nightsBetween(b.checkIn, b.checkOut)} đêm · {b.numGuests} khách
                    </p>
                  </td>
                  <td className="whitespace-nowrap font-medium tabular-nums max-lg:order-5 max-lg:ml-auto">{formatVnd(b.totalPrice)}</td>
                  <td className="max-lg:ml-auto">
                    <Badge tone={STATUS_TONES[b.status]}>{STATUS_LABELS[b.status]}</Badge>
                  </td>
                  <td className="text-right">
                    <button type="button" aria-expanded={open} aria-label={`Chi tiết đơn ${b.code}`} className="rounded-lg p-1 text-muted hover:bg-mist-100 hover:text-navy-900">
                      <ChevronDown aria-hidden className={cx('size-4 transition-transform', open && 'rotate-180')} />
                    </button>
                  </td>
                </tr>
                {open && (
                  <tr className="max-lg:border-t-0! max-lg:pt-0!">
                    <td colSpan={7} className="max-lg:basis-full lg:p-0!">
                      <Details b={b} busy={action.pending} onCancel={() => cancel(b)} />
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })
        }
      </AdminTable>
      {ask && <ReasonDialog request={ask} onClose={() => setAsk(null)} />}
      <Toast notice={action.notice} onClose={action.dismiss} />
    </div>
  )
}
