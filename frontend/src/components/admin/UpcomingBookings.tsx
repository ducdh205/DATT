import { Link } from 'react-router-dom'
import { useAdminCount } from './useAdmin'

/**
 * Trong hộp thoại ẩn homestay hoặc khóa tài khoản: còn bao nhiêu đơn sắp tới, và chuyện gì xảy ra với các đơn đó.
 * `filter` chọn đơn của ai, ví dụ 'homestayId=3'.
 */
export default function UpcomingBookings({ filter, consequence }: { filter: string; consequence: string }) {
  const query = `stage=upcoming&${filter}`
  const count = useAdminCount('bookings', query)
  if (count === undefined) return <p className="mt-2">Đang đếm đơn sắp tới…</p>
  if (count === 0) return <p className="mt-2">Không có đơn nào sắp tới.</p>
  return (
    <p className="mt-2 text-ink">
      <b>Còn {count} đơn sắp tới.</b> {consequence}{' '}
      <Link to={`/admin/bookings?${query}`} className="font-semibold text-ocean-500 hover:underline">
        Xem các đơn
      </Link>
    </p>
  )
}
