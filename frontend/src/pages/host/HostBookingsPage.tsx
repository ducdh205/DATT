import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import AddBooking from '../../components/host/AddBooking'
import ActionNotice from '../../components/host/ActionNotice'
import BookingCard from '../../components/host/BookingCard'
import BookingFilters from '../../components/host/BookingFilters'
import FilterTabs from '../../components/host/FilterTabs'
import { fetchAllBookings, filterBookings } from '../../components/host/searchBookings'
import type { ActionResult } from '../../components/host/StayActions'
import { usePendingCount } from '../../components/host/usePendingCount'
import { Button, Card, PageTitle, QueryStatus } from '../../components/ui'
import { apiFetch, errorMessage } from '../../lib/api'
import { askRejectReason } from '../../lib/ask'
import { STATUS_LABELS, todayVn } from '../../lib/format'
import { queryKeys } from '../../lib/queryKeys'
import type { Booking, BookingStatus } from '../../lib/types'

type Tab = BookingStatus | '' // '' là tab "Tất cả"

const STATUSES = ['pending', 'confirmed', 'checked_in', 'completed', 'cancelled', 'rejected'] as const
/** Đơn còn phải xử lý: ai đến sớm nhất xếp trước. Đơn đã xong giữ thứ tự mới nhất trước. */
const OPEN: Tab[] = ['pending', 'confirmed', 'checked_in']
const SHOW_STEP = 20

/** Tab mở sẵn khi người dùng chưa chọn: đang tìm thì tìm trong tất cả, có đơn chờ thì hiện đơn chờ. */
function defaultTab(search: string, pendingCount: number): Tab {
  if (search) return ''
  return pendingCount > 0 ? 'pending' : 'confirmed'
}

function emptyText(search: string, isFiltered: boolean, tab: Tab): string {
  if (search) return `Không tìm thấy đơn nào khớp “${search}”.`
  if (isFiltered) return 'Không có đơn nào khớp bộ lọc.'
  if (tab === 'pending') return 'Không có đơn nào chờ xác nhận.'
  return 'Không có đơn nào.'
}

/** /host/bookings: mọi đơn đặt phòng của chủ nhà, chia theo trạng thái. */
export default function HostBookingsPage() {
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const filter = {
    // ?code= đến từ lịch phòng ở trang tổng quan: tìm đúng một đơn đó
    text: params.get('q') ?? params.get('code') ?? '',
    homestayId: params.get('homestayId') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
  }
  const isFiltered = Object.values(filter).some(Boolean)
  const [result, setResult] = useState<ActionResult>({})
  const [limit, setLimit] = useState(SHOW_STEP)
  const list = useQuery({ queryKey: queryKeys.hostBookings, queryFn: fetchAllBookings })
  const today = todayVn()

  const found = filterBookings(list.data ?? [], filter)
  const countOf = (wanted: BookingStatus) => found.filter((booking) => booking.status === wanted).length
  const status = (params.get('status') ?? defaultTab(filter.text, countOf('pending'))) as Tab
  const shown = status ? found.filter((booking) => booking.status === status) : found
  if (OPEN.includes(status)) shown.sort((a, b) => a.checkIn.localeCompare(b.checkIn))

  // Có đơn mới trong lúc trang đang mở: con số trên menu đổi thì tải lại danh sách.
  const waiting = usePendingCount(true)
  const waitingInList = list.data?.filter((booking) => booking.status === 'pending').length
  const { refetch } = list
  useEffect(() => {
    if (waiting !== undefined && waitingInList !== undefined && waiting !== waitingInList) refetch()
  }, [waiting]) // eslint-disable-line react-hooks/exhaustive-deps

  const answer = useMutation({
    mutationFn: ({ id, action, reason }: { id: number; action: 'confirm' | 'reject'; reason?: string }) => {
      const json = action === 'reject' ? { reason: reason || undefined } : undefined
      return apiFetch<Booking>(`/bookings/${id}/${action}`, { method: 'POST', json })
    },
    onSuccess: ({ data }, { action }) => {
      setResult({ done: `${action === 'confirm' ? 'Đã xác nhận' : 'Đã từ chối'} đơn ${data.code}.` })
      return queryClient.invalidateQueries({ queryKey: queryKeys.allHost })
    },
    onError: (error) => setResult({ error: errorMessage(error) }),
  })

  function decide(booking: Booking, action: 'confirm' | 'reject') {
    const reason = action === 'reject' ? askRejectReason() : undefined
    if (reason === null) return // chủ nhà bấm Hủy ở hộp hỏi lý do
    answer.mutate({ id: booking.id, action, reason })
  }

  /** Thay bộ lọc trên địa chỉ trang, và bắt đầu lại từ đầu danh sách. */
  function show(next: URLSearchParams) {
    setResult({})
    setLimit(SHOW_STEP)
    setParams(next, { replace: true })
  }

  function changeFilter(changes: Record<string, string>) {
    const next = new URLSearchParams(params)
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value)
      else next.delete(name)
    }
    show(next)
  }

  function chooseTab(tab: Tab) {
    const next = new URLSearchParams(params)
    next.set('status', tab) // giữ cả giá trị rỗng: "Tất cả" khác với chưa chọn tab nào
    show(next)
  }

  return (
    <div>
      <PageTitle actions={<AddBooking homestayId={filter.homestayId} onDone={(done) => setResult({ done })} />}>Đơn đặt phòng</PageTitle>
      <BookingFilters filter={filter} onSearch={(q) => changeFilter({ q, code: '', status: '' })} onChange={changeFilter} />
      <FilterTabs
        label="Trạng thái"
        options={[
          ...STATUSES.map((value) => ({ value, label: STATUS_LABELS[value], count: countOf(value), alert: value === 'pending' })),
          { value: '' as const, label: 'Tất cả', count: found.length },
        ]}
        value={status}
        onChange={chooseTab}
      />
      <ActionNotice result={result} onResult={setResult} />
      <QueryStatus query={list} />
      {list.data && shown.length === 0 && (
        <Card className="py-10 text-center text-muted">
          {emptyText(filter.text, isFiltered, status)}
          {(isFiltered || status) && (
            <button type="button" className="ml-2 font-semibold text-navy-900 underline" onClick={() => show(new URLSearchParams({ status: '' }))}>
              Xem tất cả đơn
            </button>
          )}
        </Card>
      )}
      <div className="space-y-3">
        {shown.slice(0, limit).map((booking) => (
          <BookingCard
            key={booking.id}
            booking={booking}
            today={today}
            showStatus={status === ''}
            busy={answer.isPending}
            onDecide={(action) => decide(booking, action)}
            onResult={setResult}
          />
        ))}
      </div>
      {shown.length > limit && (
        <div className="mt-4 text-center">
          <Button variant="secondary" onClick={() => setLimit(limit + SHOW_STEP)}>
            Xem thêm ({shown.length - limit})
          </Button>
        </div>
      )}
    </div>
  )
}
