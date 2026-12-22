import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { User } from '../../lib/types'
import { Button } from '../ui'
import { ctaLink } from './ctaLink'

function ActionWithNote({ note, children }: { note: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      {children}
      <p className="text-center text-xs text-muted">{note}</p>
    </div>
  )
}

type Props = { user: User | null; isOwner: boolean; loginHref: string; disabled: boolean; sending: boolean; hasDates: boolean }

/** Nút cuối khung đặt phòng. Mỗi loại người dùng thấy một nút khác nhau, chỉ khách mới đặt được. */
export default function BookingAction({ user, isOwner, loginHref, disabled, sending, hasDates }: Props) {
  if (!user) {
    return (
      <ActionWithNote note="Chưa trừ tiền, chủ nhà xác nhận đơn">
        <Link to={loginHref} className={ctaLink}>
          Đăng nhập để đặt
        </Link>
      </ActionWithNote>
    )
  }
  if (isOwner) {
    return (
      <ActionWithNote note="Khách nhìn thấy khung đặt phòng này.">
        <Link to="/host/rooms" className={ctaLink}>
          Quản lý phòng của bạn
        </Link>
      </ActionWithNote>
    )
  }
  const isGuest = user.role === 'guest'
  const readyLabel = hasDates ? 'Đặt phòng' : 'Chọn ngày để đặt'
  return (
    <ActionWithNote note={isGuest ? 'Chưa trừ tiền, chủ nhà xác nhận đơn' : 'Chỉ tài khoản khách mới đặt phòng được.'}>
      <Button type="submit" className="w-full py-3" disabled={!isGuest || disabled || sending}>
        {sending ? 'Đang đặt...' : readyLabel}
      </Button>
    </ActionWithNote>
  )
}
