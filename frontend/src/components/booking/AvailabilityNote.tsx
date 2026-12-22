import { Check } from 'lucide-react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../lib/api'
import type { Availability } from '../../lib/types'

const OVERLAP_MESSAGE = 'Phòng đã có người đặt trong khoảng ngày này'

type Props = { problem: string | null; checking: boolean; error: unknown; result?: Availability }

/** Một dòng dưới ô chọn ngày: ngày sai, đang kiểm tra, lỗi, hết phòng hoặc còn phòng. */
export default function AvailabilityNote({ problem, checking, error, result }: Props) {
  if (problem) return <span className="text-rose-700">{problem}</span>
  if (checking) return <span className="text-muted">Đang kiểm tra phòng trống...</span>
  if (error) return <span className="text-rose-700">{errorMessage(error)}</span>
  if (!result) return null
  if (result.yourBookingCode) {
    return (
      <span className="text-ink">
        Bạn đã đặt phòng này những ngày này, mã đơn <b>{result.yourBookingCode}</b>.{' '}
        <Link to="/bookings" className="font-semibold text-ocean-500 hover:underline">
          Xem đơn
        </Link>
      </span>
    )
  }
  if (result.closedByHost) return <span className="text-rose-700">Chủ nhà không nhận khách những ngày này. Thử ngày hoặc phòng khác nhé.</span>
  if (!result.available) return <span className="text-rose-700">{OVERLAP_MESSAGE}. Thử ngày hoặc phòng khác nhé.</span>
  return (
    <span className="flex items-center gap-1 font-medium text-navy-700">
      <Check aria-hidden className="size-4" strokeWidth={1.8} />
      Còn phòng những ngày này
    </span>
  )
}
