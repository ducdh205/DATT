import { cx } from '../../lib/cx'
import { formatDayMonth } from '../../lib/format'
import type { AdminStats } from '../../lib/types'
import { Card } from '../ui'

/** Smallest of 2, 4, 6, 10, 20, 40, 60, 100… that is at least `n`: an axis top whose half is a whole number too. */
export function niceTop(n: number) {
  for (let unit = 1; ; unit *= 10) for (const step of [2, 4, 6, 10]) if (step * unit >= n) return step * unit
}

/**
 * Top of the y axis. When one day is far above all others (a bulk import), the axis follows the second-highest
 * day so the ordinary days stay readable; the tall bar is then drawn cut, with its real value on top.
 */
export function axisTop(counts: number[]) {
  const [first = 0, second = 0] = [...counts].sort((a, b) => b - a)
  return niceTop(second > 0 && first > 5 * second ? second : first)
}

/** New bookings per day. One series: no legend; the exact number of any day is in the hover bubble and the hidden table. */
export default function BookingsChart({ days }: { days: AdminStats['bookingsByDay'] }) {
  const top = axisTop(days.map((d) => d.count))
  const total = days.reduce((n, d) => n + d.count, 0)
  return (
    <Card>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold text-navy-900">Đơn mới 30 ngày</h2>
        <p className="text-sm text-muted">
          <span className="font-semibold text-navy-900">{total.toLocaleString('vi-VN')}</span> đơn
        </p>
      </div>
      <div aria-hidden className="mt-8 flex gap-2 text-xs text-muted">
        <div className="flex h-40 flex-col justify-between tabular-nums">
          {[top, top / 2, 0].map((v) => (
            <span key={v} className="flex h-0 items-center justify-end">
              {v.toLocaleString('vi-VN')}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-40">
            <div className="absolute inset-x-0 top-0 border-t border-line" />
            <div className="absolute inset-x-0 top-1/2 border-t border-line" />
            <div className="absolute inset-0 flex border-b border-silver-200">
              {days.map((d, i) => {
                const cut = d.count > top
                return (
                  <div key={d.date} data-testid="day-bar" className="group relative flex h-full flex-1 items-end justify-center px-px hover:bg-mist-100/70">
                    <div
                      className="relative w-full max-w-6 rounded-t-[4px] bg-ocean-500 transition-colors group-hover:bg-navy-700"
                      style={{ height: `${Math.min(1, d.count / top) * 100}%` }}
                    >
                      {cut && (
                        <>
                          <span className="absolute inset-x-0 bottom-full mb-1 flex justify-center font-semibold text-navy-900 group-hover:opacity-0">{d.count.toLocaleString('vi-VN')}</span>
                          <span data-testid="cut-mark" className="absolute -inset-x-0.5 top-5 h-1 -skew-y-12 bg-white" />
                        </>
                      )}
                    </div>
                    <div
                      className={cx(
                        'pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-lg bg-navy-900 px-2 py-1 text-white group-hover:block',
                        i < 3 ? 'left-0' : i > days.length - 4 && 'right-0',
                      )}
                    >
                      <span className="font-semibold">{d.count.toLocaleString('vi-VN')} đơn</span> · {formatDayMonth(d.date)}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
          <div className="mt-1.5 flex">
            {days.map((d, i) => {
              const fromEnd = days.length - 1 - i
              return (
                <span key={d.date} className="flex h-4 flex-1 justify-center whitespace-nowrap">
                  {fromEnd % 7 === 0 && <span className="w-0 [&>span]:-translate-x-1/2"><span className="inline-block">{fromEnd === 0 ? 'Nay' : formatDayMonth(d.date)}</span></span>}
                </span>
              )
            })}
          </div>
        </div>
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
