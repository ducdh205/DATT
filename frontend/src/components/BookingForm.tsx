import { useMutation, useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, apiFetch, errorMessage } from '../lib/api'
import { addDays, formatVnd, todayVn } from '../lib/format'
import type { Availability, Booking, Room } from '../lib/types'
import { Alert, Button, Field, Input, Textarea } from './ui'

export const OVERLAP_MESSAGE = 'Phòng đã có người đặt trong khoảng ngày này'

function bookingErrorText(error: Error | null): string | null {
  if (!error) return null
  if (error instanceof ApiError && error.code === 'BOOKING_OVERLAP') return OVERLAP_MESSAGE
  return errorMessage(error)
}

/** The line under the form: date error, "checking...", sold out, or the total price. */
function AvailabilityNote({ validDates, checking, result }: { validDates: boolean; checking: boolean; result?: Availability }) {
  if (!validDates) return <span className="text-rose-700">Ngày trả phòng phải sau ngày nhận phòng.</span>
  if (checking) return <span className="text-muted">Đang kiểm tra phòng trống...</span>
  if (!result) return null
  if (!result.available) return <span className="text-rose-700">{OVERLAP_MESSAGE}.</span>
  return (
    <span className="flex items-baseline justify-between rounded-xl bg-mist-100 px-3 py-2">
      <span className="text-muted">Tổng {result.nights} đêm</span>
      <strong className="text-lg text-navy-900">{formatVnd(result.totalPrice)}</strong>
    </span>
  )
}

export default function BookingForm({ room, initialCheckIn, initialCheckOut }: { room: Room; initialCheckIn?: string; initialCheckOut?: string }) {
  const [checkIn, setCheckIn] = useState(initialCheckIn ?? addDays(todayVn(), 7))
  const [checkOut, setCheckOut] = useState(initialCheckOut ?? addDays(todayVn(), 8))
  const [guests, setGuests] = useState(Math.min(2, room.capacity))
  const [note, setNote] = useState('')
  const validDates = checkOut > checkIn

  // re-checked whenever the dates change
  const availability = useQuery({
    queryKey: ['availability', room.id, checkIn, checkOut],
    queryFn: () => apiFetch<Availability>(`/rooms/${room.id}/availability?checkIn=${checkIn}&checkOut=${checkOut}`),
    enabled: validDates,
  })

  const book = useMutation({
    mutationFn: () =>
      apiFetch<Booking>('/bookings', { method: 'POST', json: { roomId: room.id, checkIn, checkOut, numGuests: guests, ...(note ? { note } : {}) } }),
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    book.mutate()
  }

  if (book.isSuccess) {
    return (
      <Alert tone="success">
        Đã gửi đơn <span className="font-mono font-semibold">{book.data.data.code}</span>, chờ chủ nhà xác nhận.{' '}
        <Link to="/bookings" className="font-medium underline">
          Xem đơn của tôi
        </Link>
      </Alert>
    )
  }

  const bookError = bookingErrorText(book.error)
  const unavailable = availability.data && !availability.data.data.available

  return (
    <form onSubmit={submit} aria-label={`Đặt ${room.name}`} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nhận phòng">
          <Input type="date" required min={todayVn()} value={checkIn} onChange={(e) => setCheckIn(e.target.value)} />
        </Field>
        <Field label="Trả phòng">
          <Input type="date" required min={addDays(checkIn, 1)} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
        </Field>
        <Field label="Số khách">
          <Input type="number" required min={1} max={room.capacity} value={guests} onChange={(e) => setGuests(Number(e.target.value))} />
        </Field>
      </div>
      <Field label="Ghi chú cho chủ nhà">
        <Textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="text-sm" aria-live="polite">
        <AvailabilityNote validDates={validDates} checking={availability.isFetching} result={availability.data?.data} />
      </div>
      {bookError && <Alert>{bookError}</Alert>}
      <Button type="submit" className="w-full py-3" disabled={!validDates || !!unavailable || book.isPending}>
        {book.isPending ? 'Đang đặt...' : 'Đặt phòng'}
      </Button>
    </form>
  )
}
