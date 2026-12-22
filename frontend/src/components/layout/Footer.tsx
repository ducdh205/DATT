import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { useDuc } from '../../chat/DucContext'
import { cx } from '../../lib/cx'
import { DESTINATIONS } from '../../lib/destinations'
import { searchHref } from '../../lib/filters'
import { SEARCH_PATH } from '../../lib/routes'
import Logo from './Logo'

const YEAR = new Date().getFullYear()
const headingClass = 'mb-3.5 text-[11px] font-semibold uppercase tracking-[0.24em] text-white'

/** Chân trang cho khách. `gap`: chừa khoảng trống phía trên. */
export function Footer({ gap }: { gap: boolean }) {
  const { setOpen } = useDuc()
  // Trang "Đơn của tôi" chỉ dành cho khách. Người chưa đăng nhập bấm vào sẽ được đưa tới trang đăng nhập.
  const { user } = useAuth()
  const showBookings = !user || user.role === 'guest'
  return (
    <footer className={cx('bg-navy-950 text-mist-300', gap && 'mt-12')}>
      <div className="mx-auto grid max-w-6xl gap-8 px-4 pt-14 text-sm sm:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-3">
          <Logo light />
          <p className="max-w-xs">Homestay chọn lọc tại 8 điểm đến, cùng trợ lý Đức tìm và đặt phòng giúp bạn.</p>
        </div>
        <div>
          <p className={headingClass}>Điểm đến</p>
          <ul className="grid grid-cols-2 gap-1.5">
            {DESTINATIONS.map(({ province }) => (
              <li key={province}>
                <Link to={searchHref({ province })} className="hover:text-white">
                  {province}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className={headingClass}>Hỗ trợ</p>
          <ul className="space-y-1.5">
            <li>
              <Link to={SEARCH_PATH} className="hover:text-white">
                Tìm phòng
              </Link>
            </li>
            {showBookings && (
              <li>
                <Link to="/bookings" className="hover:text-white">
                  Đơn của tôi
                </Link>
              </li>
            )}
            {!user && (
              <li>
                <Link to="/register?role=host" className="hover:text-white">
                  Đăng homestay cho thuê
                </Link>
              </li>
            )}
            <li>
              <button type="button" onClick={() => setOpen(true)} className="hover:text-white">
                Trò chuyện với Đức
              </button>
            </li>
          </ul>
        </div>
      </div>
      <p className="mx-auto mt-10 max-w-6xl border-t border-white/10 px-4 py-5 text-center text-xs text-faint">
        Ảnh minh họa: Unsplash, Flickr, Wikimedia (CC) · © {YEAR} HST
      </p>
    </footer>
  )
}

/** Chân trang một dòng cho trang chủ nhà và quản trị. */
export function SlimFooter() {
  return <footer className="mt-8 border-t border-line py-4 text-center text-xs text-muted">© {YEAR} HST</footer>
}
