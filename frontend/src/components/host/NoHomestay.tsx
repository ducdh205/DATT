import AddHomestayLink from './AddHomestayLink'
import { Card } from '../ui'

/** Chủ nhà mới đăng ký: chưa có homestay thì chưa thêm phòng hay nhận đơn được. */
export default function NoHomestay() {
  return (
    <Card className="flex flex-col items-center gap-3 py-10 text-center">
      <p className="text-lg font-semibold text-navy-900">Bạn chưa có homestay nào</p>
      <p className="max-w-md text-sm text-muted">Tạo homestay, thêm phòng và ảnh, quản trị viên duyệt xong là khách tìm thấy.</p>
      <AddHomestayLink />
    </Card>
  )
}
