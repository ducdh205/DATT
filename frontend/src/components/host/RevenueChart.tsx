import { cx } from '../../lib/cx'
import { formatVnd } from '../../lib/format'
import type { RevenueTotals } from '../../lib/types'
import { niceTop } from '../admin/BookingsChart'
import { Card } from '../ui'

const MILLION = 1_000_000
const NOTHING: RevenueTotals = { revenue: 0, upcomingRevenue: 0, bookings: 0 }

/** Hai phần của cột. Hai màu đã kiểm tra: người mù màu vẫn phân biệt được. */
const STAYED = { label: 'Khách đã đến ở', color: 'bg-navy-700' }
const UPCOMING = { label: 'Chưa nhận phòng', color: 'bg-[#6f97dd]' }

type Props = { year: number; selectedMonth: string; byMonth: (RevenueTotals & { month: string })[] }

/** Doanh thu 12 tháng của một năm, mỗi tháng một cột hai phần. Tháng không có đơn vẫn có chỗ trên biểu đồ. */
export default function RevenueChart({ year, selectedMonth, byMonth }: Props) {
  const months = Array.from({ length: 12 }, (_, index) => {
    const number = String(index + 1).padStart(2, '0')
    const totals = byMonth.find((item) => item.month === `${year}-${number}`) ?? NOTHING
    return { number, name: `Tháng ${index + 1}`, stayed: totals.revenue - totals.upcomingRevenue, ...totals }
  })
  const top = niceTop(Math.max(...months.map((month) => month.revenue)) / MILLION) * MILLION
  const height = (amount: number) => `${(amount / top) * 100}%`

  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-semibold text-navy-900">Doanh thu từng tháng năm {year}</h2>
        <p className="flex flex-wrap gap-x-4 text-xs text-muted">
          {[STAYED, UPCOMING].map(({ label, color }) => (
            <span key={label} className="inline-flex items-center gap-1.5">
              <span className={cx('size-3 rounded-[3px]', color)} />
              {label}
            </span>
          ))}
        </p>
      </div>
      <div aria-hidden className="mt-8 flex gap-2 text-xs text-muted">
        <div className="flex h-48 flex-col justify-between tabular-nums">
          {[top, top / 2, 0].map((amount) => (
            <span key={amount} className="flex h-0 items-center justify-end whitespace-nowrap">
              {amount === 0 ? 0 : `${(amount / MILLION).toLocaleString('vi-VN')} tr`}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-48">
            <div className="absolute inset-x-0 top-0 border-t border-line" />
            <div className="absolute inset-x-0 top-1/2 border-t border-line" />
            <div className="absolute inset-0 flex border-b border-silver-200">
              {months.map((month, index) => (
                <div
                  key={month.number}
                  className={cx(
                    'group relative flex h-full flex-1 flex-col items-center justify-end gap-0.5 px-0.5 hover:bg-mist-100/70',
                    month.number === selectedMonth && 'bg-mist-100',
                  )}
                >
                  {month.upcomingRevenue > 0 && <div className={cx('w-full max-w-6 rounded-t-[4px]', UPCOMING.color)} style={{ height: height(month.upcomingRevenue) }} />}
                  {month.stayed > 0 && <div className={cx('w-full max-w-6', month.upcomingRevenue === 0 && 'rounded-t-[4px]', STAYED.color)} style={{ height: height(month.stayed) }} />}
                  <div
                    className={cx(
                      'pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-lg bg-navy-900 px-2.5 py-1.5 text-white group-hover:block',
                      index < 4 && 'left-0',
                      index > 7 && 'right-0',
                    )}
                  >
                    <p className="font-semibold">
                      {month.name} · {month.bookings} đơn
                    </p>
                    <p>
                      {STAYED.label}: {formatVnd(month.stayed)}
                    </p>
                    <p>
                      {UPCOMING.label}: {formatVnd(month.upcomingRevenue)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-1.5 flex">
            {months.map((month, index) => (
              <span key={month.number} className={cx('flex-1 text-center', month.number === selectedMonth && 'font-semibold text-navy-900')}>
                <span className="max-sm:hidden">T</span>
                {index + 1}
              </span>
            ))}
          </div>
        </div>
      </div>
      {/* sr-only đặt ở thẻ bọc ngoài: bảng không chịu co về 1px nên làm trang tràn ngang trên điện thoại. */}
      <div className="sr-only">
        <table>
          <caption>Doanh thu từng tháng năm {year}</caption>
          <thead>
            <tr>
              <th scope="col">Tháng</th>
              <th scope="col">{STAYED.label}</th>
              <th scope="col">{UPCOMING.label}</th>
            </tr>
          </thead>
          <tbody>
            {months.map((month) => (
              <tr key={month.number}>
                <th scope="row">{month.name}</th>
                <td>{formatVnd(month.stayed)}</td>
                <td>{formatVnd(month.upcomingRevenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
