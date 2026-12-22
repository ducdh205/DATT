import { useState } from 'react'
import { NO_FILTERS, STAGES, quickFilters } from '../../components/admin/bookingFilters'
import BookingRow from '../../components/admin/BookingRow'
import { ReasonDialog, type ReasonRequest } from '../../components/admin/Dialog'
import { AdminTable, SearchInput, Toast } from '../../components/admin/shared'
import { useAdminAction, useAdminList } from '../../components/admin/useAdmin'
import { DateInput, PageAlert, PageTitle, Select } from '../../components/ui'
import { cx } from '../../lib/cx'
import { STATUS_LABELS, formatDate, formatVnd, todayVn } from '../../lib/format'
import type { AdminBooking } from '../../lib/types'

/** /admin/bookings: tìm, lọc, xem chi tiết và hủy đơn của mọi chủ nhà. */
export default function AdminBookingsPage() {
  const list = useAdminList<AdminBooking>('/admin/bookings', Object.keys(NO_FILTERS))
  const { filters, setFilters } = list
  const action = useAdminAction()
  const [ask, setAsk] = useState<ReasonRequest | null>(null)
  const [toggled, setToggled] = useState<{ id: number; open: boolean } | null>(null)
  const today = todayVn()
  const datesReversed = Boolean(filters.from && filters.to && filters.from > filters.to)

  const homestayName = list.query.data?.data[0]?.room.homestay.name
  const byBookedDay = filters.dateBy === 'createdAt'

  // Một ô chọn cho cả trạng thái và giai đoạn: chọn cái này thì bỏ cái kia.
  const chooseStatus = (choice: string) => setFilters(choice in STAGES ? { status: '', stage: choice } : { status: choice, stage: '' })

  const cancel = (booking: AdminBooking) =>
    setAsk({
      title: `Hủy đơn ${booking.code}`,
      about: (
        <>
          <p className="font-semibold text-ink">
            {booking.guest.name} · {formatVnd(booking.totalPrice)}
          </p>
          <p>
            {booking.room.homestay.name}, {formatDate(booking.checkIn)} → {formatDate(booking.checkOut)}
          </p>
          <p className="mt-1">Khách sẽ thấy lý do. Không hoàn tác được.</p>
        </>
      ),
      confirm: 'Hủy đơn',
      reasons: ['Khách yêu cầu', 'Chủ nhà không đón được', 'Nghi ngờ gian lận'],
      onConfirm: (reason) => action.run(`/admin/bookings/${booking.id}/cancel`, `Đã hủy đơn ${booking.code}`, { reason }),
    })

  return (
    <div>
      <PageTitle>Đơn đặt</PageTitle>
      <div className="mb-3 grid gap-3 sm:grid-cols-[1fr_11rem] xl:grid-cols-[1fr_11rem_auto]">
        <SearchInput label="Tìm đơn" placeholder="Mã đơn, khách, homestay hoặc chủ nhà" value={filters.q} onSearch={(q) => setFilters({ q })} />
        <Select aria-label="Trạng thái" value={filters.stage || filters.status} onChange={(e) => chooseStatus(e.target.value)}>
          <option value="">Mọi trạng thái</option>
          {Object.entries(STAGES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-muted sm:col-span-2 xl:col-span-1">
          <Select aria-label="Lọc theo ngày" className="max-sm:basis-full sm:w-36!" value={filters.dateBy} onChange={(e) => setFilters({ dateBy: e.target.value })}>
            <option value="">Nhận phòng</option>
            <option value="createdAt">Ngày đặt</option>
          </Select>
          <DateInput className="min-w-36 flex-1" aria-label={byBookedDay ? 'Đặt từ' : 'Nhận phòng từ'} value={filters.from} onChange={(e) => setFilters({ from: e.target.value })} />
          <span>→</span>
          <DateInput className="min-w-36 flex-1" aria-label="đến" min={filters.from} value={filters.to} onChange={(e) => setFilters({ to: e.target.value })} />
        </div>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {quickFilters(today).map(({ label, set }) => {
          const active = Object.entries(set).every(([name, value]) => filters[name] === value)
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
      {filters.homestayId && (
        <p className="mb-3 text-sm text-ink">
          Chỉ hiện đơn của {homestayName ? `“${homestayName}”` : 'một homestay'}.{' '}
          <button type="button" className="font-semibold text-ocean-500 hover:underline" onClick={() => setFilters({ homestayId: '' })}>
            Hiện mọi homestay
          </button>
        </p>
      )}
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
          bookings.map((booking) => {
            // Tìm đúng một đơn thì mở sẵn chi tiết của đơn đó.
            const open = toggled?.id === booking.id ? toggled.open : bookings.length === 1
            return (
              <BookingRow
                key={booking.id}
                booking={booking}
                today={today}
                open={open}
                busy={action.pending}
                onToggle={() => setToggled({ id: booking.id, open: !open })}
                onCancel={() => cancel(booking)}
              />
            )
          })
        }
      </AdminTable>
      {ask && <ReasonDialog request={ask} onClose={() => setAsk(null)} />}
      <Toast notice={action.notice} onClose={action.dismiss} />
    </div>
  )
}
