import { LogOut } from 'lucide-react'
import { useEffect, type ComponentProps } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { cx } from '../../lib/cx'
import { Button } from '../ui'

const NO_RETURN_PATHS = ['/', '/login', '/register', '/forgot-password']

type HeaderButtonProps = ComponentProps<typeof Button> & { overlay: boolean; overlayClass: string }

/** Nút trên thanh đầu trang. Khi thanh nằm đè lên ảnh lớn của trang chủ thì nút có chữ trắng, nền trong. */
function HeaderButton({ overlay, overlayClass, variant, ...rest }: HeaderButtonProps) {
  if (!overlay) return <Button variant={variant} className="min-h-11 whitespace-nowrap max-sm:px-2.5 max-[359px]:px-1.5 max-[359px]:text-xs lg:min-h-0" {...rest} />
  return (
    <button
      type="button"
      className={cx('inline-flex min-h-11 items-center justify-center rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap text-white transition-colors max-sm:px-2.5 max-[359px]:px-1.5 max-[359px]:text-xs lg:min-h-0', overlayClass)}
      {...rest}
    />
  )
}

/** Góc phải đầu trang: tên người dùng và nút đăng xuất, hoặc hai nút đăng nhập và đăng ký. */
export default function AccountArea({ overlay }: { overlay: boolean }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname, search, state } = useLocation()
  const isSigningOut = Boolean(state?.signOut)

  // Về trang chủ xong mới đăng xuất. Đăng xuất trước thì trang cần đăng nhập sẽ đẩy về /login;
  // còn nếu người dùng chọn ở lại một form chưa lưu thì không tới được trang chủ, nên vẫn đăng nhập.
  const signOut = () => navigate('/', { state: { signOut: true } })
  useEffect(() => {
    if (!isSigningOut) return
    logout()
    navigate('/', { replace: true, state: null })
  }, [isSigningOut, logout, navigate])

  if (!user) {
    // Đăng nhập xong thì quay lại trang đang xem. Trang chủ và chính các trang đăng nhập thì không cần nhớ.
    const hasPageToReturn = !NO_RETURN_PATHS.includes(pathname)
    const next = hasPageToReturn ? `?next=${encodeURIComponent(pathname + search)}` : ''
    return (
      <div className="flex shrink-0 gap-1 sm:gap-2">
        <HeaderButton overlay={overlay} overlayClass="hover:bg-white/10" variant="ghost" onClick={() => navigate(`/login${next}`)}>
          Đăng nhập
        </HeaderButton>
        <HeaderButton overlay={overlay} overlayClass="border border-white/60 hover:bg-white hover:text-navy-900" onClick={() => navigate(`/register${next}`)}>
          Đăng ký
        </HeaderButton>
      </div>
    )
  }

  return (
    <div className={cx('ml-auto flex shrink-0 items-center gap-2 text-sm md:gap-3', overlay ? 'text-white' : 'text-ink')}>
      <Link to="/account" title="Tài khoản của tôi" className="flex min-h-11 min-w-11 items-center justify-center gap-2 hover:underline lg:min-h-0" data-testid="current-user">
        <span aria-hidden className={cx('flex size-8 items-center justify-center rounded-full text-xs font-bold', overlay ? 'bg-white text-navy-900' : 'bg-navy-900 text-white')}>
          {user.name.trim().charAt(0).toUpperCase()}
        </span>
        <span className="max-w-40 truncate max-md:sr-only">{user.name}</span>
      </Link>
      <HeaderButton overlay={overlay} overlayClass="border border-white/60 hover:bg-white/10" variant="secondary" aria-label="Đăng xuất" onClick={signOut}>
        <LogOut aria-hidden className="size-4 md:hidden" />
        <span className="hidden md:inline">Đăng xuất</span>
      </HeaderButton>
    </div>
  )
}
