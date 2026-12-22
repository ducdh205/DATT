import { Link } from 'react-router-dom'
import type { Homestay } from '../../lib/types'
import { PageAlert } from '../ui'

const SHOW_APPROVED_MS = 7 * 24 * 3_600_000 // tin vừa được duyệt hiện trong một tuần

const isJustApproved = ({ approvedAt }: Homestay) => Boolean(approvedAt && Date.now() - Date.parse(approvedAt) < SHOW_APPROVED_MS)

/** Câu trả lời của quản trị viên về homestay: vừa được duyệt, bị từ chối và phải sửa, hoặc đang bị ẩn. */
export default function HomestayNews({ homestays }: { homestays: Homestay[] }) {
  return (
    <>
      {homestays.filter(isJustApproved).map((homestay) => (
        <PageAlert key={homestay.id} tone="success">
          “{homestay.name}” đã được duyệt, khách tìm thấy và đặt được rồi.{' '}
          <Link to={`/homestays/${homestay.id}`} className="font-semibold underline">
            Xem trang khách thấy
          </Link>
        </PageAlert>
      ))}
      {homestays
        .filter((homestay) => homestay.status === 'rejected')
        .map((homestay) => (
          <PageAlert key={homestay.id}>
            “{homestay.name}” chưa được duyệt. Lý do: {homestay.rejectReason ?? 'không ghi'}.{' '}
            <Link to={`/host/homestays/${homestay.id}`} className="font-semibold underline">
              Sửa và gửi duyệt lại
            </Link>
          </PageAlert>
        ))}
      {homestays
        .filter((homestay) => homestay.adminHiddenAt)
        .map((homestay) => (
          <PageAlert key={homestay.id}>
            “{homestay.name}” đang bị admin ẩn, khách không tìm thấy và không đặt được. Lý do: {homestay.adminHiddenReason ?? 'không ghi'}. Các đơn đã đặt vẫn còn.
          </PageAlert>
        ))}
    </>
  )
}
