import { useQuery } from '@tanstack/react-query'
import { Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import ActionNotice from '../../components/host/ActionNotice'
import CalendarSection from '../../components/host/CalendarSection'
import HomestayNews from '../../components/host/HomestayNews'
import HostSteps from '../../components/host/HostSteps'
import type { ActionResult } from '../../components/host/StayActions'
import NoHomestay from '../../components/host/NoHomestay'
import TodayBoard from '../../components/host/TodayBoard'
import { PageAlert, PageTitle, QueryStatus, Select } from '../../components/ui'
import { apiFetch } from '../../lib/api'
import { formatDayMonth, todayVn } from '../../lib/format'
import { KEEP_FRESH } from '../../lib/keepFresh'
import { queryKeys } from '../../lib/queryKeys'
import type { Homestay, HostOverview } from '../../lib/types'
import { useUrlParams } from '../../lib/useUrlParams'

/** /host: hôm nay ai đến, ai đang ở, ai trả phòng, và lịch phòng 14 ngày. */
export default function HostOverviewPage() {
  const today = todayVn()
  // Homestay đang chọn và ngày đầu của lịch nằm trên địa chỉ trang, nên bấm Back từ một đơn sẽ về đúng chỗ cũ.
  const { params, setParam } = useUrlParams()
  const homestayId = params.get('homestayId') ?? ''
  const from = params.get('from') ?? today
  const [result, setResult] = useState<ActionResult>({})

  const homestays = useQuery({ queryKey: queryKeys.hostHomestays, queryFn: () => apiFetch<Homestay[]>('/host/homestays') })
  const overview = useQuery({
    queryKey: queryKeys.hostOverview(homestayId),
    queryFn: () => apiFetch<HostOverview>(`/host/overview${homestayId ? `?homestayId=${homestayId}` : ''}`),
    ...KEEP_FRESH,
  })
  const board = overview.data?.data
  const mine = homestays.data?.data.filter((homestay) => homestay.status !== 'hidden') // bỏ homestay chủ nhà đã xóa
  const hasNoHomestay = mine?.length === 0
  // Chưa homestay nào được đăng thì chưa thể có đơn: hiện việc cần làm thay cho một bảng toàn số 0.
  const newcomer = mine?.every((homestay) => homestay.status !== 'published') ? mine[0] : undefined
  const hasBoard = !hasNoHomestay && !newcomer

  return (
    <div>
      <PageTitle
        actions={
          <div className="flex gap-2 max-sm:w-full">
            <Select aria-label="Homestay" value={homestayId} onChange={(e) => setParam('homestayId', e.target.value)} className="sm:w-64">
              <option value="">Tất cả homestay</option>
              {mine?.map((homestay) => (
                <option key={homestay.id} value={homestay.id}>
                  {homestay.name}
                </option>
              ))}
            </Select>
            <Link
              to={`/host/revenue${homestayId ? `?homestayId=${homestayId}` : ''}`}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-silver-200 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-mist-100"
            >
              <Wallet aria-hidden className="size-4" strokeWidth={1.8} />
              Doanh thu
            </Link>
          </div>
        }
      >
        Hôm nay{board ? `, ${formatDayMonth(board.date)}` : ''}
      </PageTitle>
      <ActionNotice result={result} onResult={setResult} />
      <QueryStatus query={overview} />
      {board && board.staleConfirmedCount > 0 && (
        <PageAlert tone="info">
          {board.staleConfirmedCount} đơn đã qua ngày trả phòng chưa đánh dấu —{' '}
          <Link to={`/host/bookings?status=confirmed${homestayId ? `&homestayId=${homestayId}` : ''}`} className="font-semibold underline">
            xem
          </Link>
        </PageAlert>
      )}
      <HomestayNews homestays={mine ?? []} />
      {hasNoHomestay && <NoHomestay />}
      {newcomer && <HostSteps homestay={newcomer} />}
      {board && hasBoard && <TodayBoard overview={board} today={today} homestayId={homestayId} onResult={setResult} />}

      {hasBoard && (
        <CalendarSection from={from} today={today} homestayId={homestayId} showFrom={(day) => setParam('from', day === today ? '' : day)} />
      )}
    </div>
  )
}
