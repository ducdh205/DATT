import { useQuery } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import HomestayRevenue from '../../components/host/HomestayRevenue'
import RevenueChart from '../../components/host/RevenueChart'
import { Button, Card, PageTitle, QueryStatus, Select } from '../../components/ui'
import { apiFetch } from '../../lib/api'
import { cx } from '../../lib/cx'
import { addDays, formatVnd, todayVn } from '../../lib/format'
import { queryKeys } from '../../lib/queryKeys'
import type { Homestay, HostStats } from '../../lib/types'
import { useUrlParams } from '../../lib/useUrlParams'

type Period = { from: string; to: string }

const MONTHS = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, '0'))

/** Ngày đầu và ngày cuối của một tháng, hoặc của cả năm khi `month` rỗng. */
function periodOf(year: number, month: string): Period {
  if (!month) return { from: `${year}-01-01`, to: `${year}-12-31` }
  const firstDay = `${year}-${month}-01`
  const nextMonth = addDays(firstDay, 31).slice(0, 7) // tháng dài nhất có 31 ngày nên luôn sang tháng sau
  return { from: firstDay, to: addDays(`${nextMonth}-01`, -1) }
}

function useHostStats({ from, to }: Period, homestayId: string) {
  const homestayFilter = homestayId ? `&homestayId=${homestayId}` : ''
  return useQuery({
    queryKey: queryKeys.hostStats(from, to, homestayId),
    queryFn: () => apiFetch<HostStats>(`/stats/host?from=${from}&to=${to}${homestayFilter}`),
    placeholderData: (previous) => previous, // giữ số cũ trên màn hình trong lúc tải
  })
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold text-navy-900">{value}</p>
    </Card>
  )
}

/** /host/revenue: tiền thu được theo tháng, theo homestay, và tiền của những đơn khách chưa đến. */
export default function HostRevenuePage() {
  const { params, setParam } = useUrlParams()
  const year = Number(params.get('year')) || Number(todayVn().slice(0, 4))
  const month = params.get('month') ?? ''
  const homestayId = params.get('homestayId') ?? ''

  const homestays = useQuery({ queryKey: queryKeys.hostHomestays, queryFn: () => apiFetch<Homestay[]>('/host/homestays') })
  const period = periodOf(year, month)
  const wholeYear = useHostStats(periodOf(year, ''), homestayId) // biểu đồ luôn vẽ đủ năm, kể cả khi đang xem một tháng
  const chosen = useHostStats(period, homestayId)
  const stats = chosen.data?.data
  const yearStats = wholeYear.data?.data
  const periodName = month ? `tháng ${Number(month)}/${year}` : `năm ${year}`

  return (
    <div>
      <PageTitle
        actions={
          <Select aria-label="Homestay" value={homestayId} onChange={(event) => setParam('homestayId', event.target.value)} className="sm:w-64">
            <option value="">Tất cả homestay</option>
            {homestays.data?.data.map((homestay) => (
              <option key={homestay.id} value={homestay.id}>
                {homestay.name}
              </option>
            ))}
          </Select>
        }
      >
        Doanh thu
      </PageTitle>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="secondary" aria-label="Năm trước" onClick={() => setParam('year', String(year - 1))}>
          ‹
        </Button>
        <span className="min-w-20 text-center font-semibold text-navy-900">Năm {year}</span>
        <Button variant="secondary" aria-label="Năm sau" onClick={() => setParam('year', String(year + 1))}>
          ›
        </Button>
        <Select aria-label="Tháng" value={month} onChange={(event) => setParam('month', event.target.value)} className="w-36!">
          <option value="">Cả năm</option>
          {MONTHS.map((number) => (
            <option key={number} value={number}>
              Tháng {Number(number)}
            </option>
          ))}
        </Select>
      </div>
      <QueryStatus query={chosen} />
      {stats && (
        <div className={cx('space-y-4 transition-opacity', chosen.isPlaceholderData && 'opacity-50')}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Figure label="Khách đã đến ở" value={formatVnd(stats.revenue - stats.upcomingRevenue)} />
            <Link to={`/host/bookings?status=confirmed&from=${period.from}&to=${period.to}${homestayId ? `&homestayId=${homestayId}` : ''}`} className="group">
              <Card className="h-full transition-colors group-hover:border-mist-300">
                <p className="flex items-center justify-between text-sm text-muted">
                  Đã xác nhận, chưa nhận phòng
                  <ChevronRight aria-hidden className="size-4 text-faint" />
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-navy-900">{formatVnd(stats.upcomingRevenue)}</p>
              </Card>
            </Link>
            <Figure label="Số đơn" value={stats.bookings.toLocaleString('vi-VN')} />
            <Figure label="Lấp đầy" value={`${(stats.occupancyRate * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`} />
          </div>
          {yearStats && <RevenueChart year={year} selectedMonth={month} byMonth={yearStats.byMonth} />}
          {stats.bookings === 0 ? <Card className="py-8 text-center text-muted">Chưa có đơn nào nhận phòng trong {periodName}.</Card> : <HomestayRevenue rows={stats.byHomestay} />}
          <p className="text-xs text-muted">Tiền của một đơn tính vào tháng khách nhận phòng. Đơn chờ xác nhận, đã hủy và bị từ chối không tính.</p>
        </div>
      )}
    </div>
  )
}
