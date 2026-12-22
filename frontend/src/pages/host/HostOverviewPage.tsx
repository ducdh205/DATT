import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import ActionNotice from '../../components/host/ActionNotice'
import CalendarSection from '../../components/host/CalendarSection'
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
  const hasNoHomestay = homestays.data?.data.length === 0

  return (
    <div>
      <PageTitle
        actions={
          <Select aria-label="Homestay" value={homestayId} onChange={(e) => setParam('homestayId', e.target.value)} className="sm:w-64">
            <option value="">Tất cả homestay</option>
            {homestays.data?.data.map((homestay) => (
              <option key={homestay.id} value={homestay.id}>
                {homestay.name}
              </option>
            ))}
          </Select>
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
      {hasNoHomestay && <NoHomestay />}
      {board && !hasNoHomestay && <TodayBoard overview={board} today={today} homestayId={homestayId} onResult={setResult} />}

      {!hasNoHomestay && (
        <CalendarSection from={from} today={today} homestayId={homestayId} showFrom={(day) => setParam('from', day === today ? '' : day)} />
      )}
    </div>
  )
}
