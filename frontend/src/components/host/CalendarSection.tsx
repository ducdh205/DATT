import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { apiFetch } from '../../lib/api'
import { cx } from '../../lib/cx'
import { addDays, formatDayMonth } from '../../lib/format'
import { queryKeys } from '../../lib/queryKeys'
import type { HostCalendar, RoomBlock } from '../../lib/types'
import { Button, PageAlert, QueryStatus } from '../ui'
import AddBooking from './AddBooking'
import { BlockDaysDialog, UnblockDialog } from './BlockDays'
import { occupancy, type CalendarRoom } from './calendarRooms'
import RoomCalendar from './RoomCalendar'

const WINDOW = 14 // số ngày hiện trên lịch

/** Hộp thoại đang mở: chặn thêm ngày, hoặc xem một khoảng đã chặn. */
type OpenDialog = { type: 'block' } | { type: 'unblock'; room: CalendarRoom; block: RoomBlock }

type Props = { from: string; today: string; homestayId: string; showFrom: (day: string) => void }

/** Lịch phòng 14 ngày: lùi, tiến, về hôm nay, thêm đơn, chặn ngày và mở lại. */
export default function CalendarSection({ from, today, homestayId, showFrom }: Props) {
  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  const [message, setMessage] = useState('')
  const homestayFilter = homestayId ? `&homestayId=${homestayId}` : ''
  const calendar = useQuery({
    queryKey: queryKeys.hostCalendar(from, homestayId),
    queryFn: () => apiFetch<HostCalendar>(`/host/calendar?from=${from}&days=${WINDOW}${homestayFilter}`),
    placeholderData: (previous) => previous, // giữ lịch cũ trên màn hình trong lúc tải 14 ngày tiếp theo
  })
  const rooms = calendar.data?.data.rooms ?? []
  const close = () => setDialog(null)
  const finish = (done: string) => {
    setMessage(done)
    close()
  }

  return (
    <>
      <div className="mb-3 mt-8 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h2 className="font-display text-2xl font-bold text-navy-900">Lịch phòng</h2>
          <p className="text-sm text-muted">
            {formatDayMonth(from)}–{formatDayMonth(addDays(from, WINDOW - 1))}
            {calendar.data && !calendar.isPlaceholderData && (
              <>
                {' · '}lấp đầy <b className="text-navy-900">{occupancy(calendar.data.data)}%</b>
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {rooms.length > 0 && (
            <div className="flex gap-2">
              <AddBooking homestayId={homestayId} onDone={finish} />
              <Button variant="secondary" onClick={() => setDialog({ type: 'block' })}>
                Chặn ngày
              </Button>
            </div>
          )}
          <div className="flex gap-2">
            <Button variant="secondary" aria-label="14 ngày trước" onClick={() => showFrom(addDays(from, -WINDOW))}>
              ‹
            </Button>
            <Button variant="secondary" disabled={from === today} onClick={() => showFrom(today)}>
              Hôm nay
            </Button>
            <Button variant="secondary" aria-label="14 ngày sau" onClick={() => showFrom(addDays(from, WINDOW))}>
              ›
            </Button>
          </div>
        </div>
      </div>
      {message && <PageAlert tone="success">{message}</PageAlert>}
      <QueryStatus query={calendar} />
      {calendar.data && (
        <div className={cx('transition-opacity', calendar.isPlaceholderData && 'pointer-events-none opacity-50')}>
          <RoomCalendar data={calendar.data.data} onOpenBlock={(room, block) => setDialog({ type: 'unblock', room, block })} />
        </div>
      )}
      {dialog?.type === 'block' && <BlockDaysDialog rooms={rooms} onClose={close} onDone={finish} />}
      {dialog?.type === 'unblock' && <UnblockDialog room={dialog.room} block={dialog.block} onClose={close} onDone={finish} />}
    </>
  )
}
