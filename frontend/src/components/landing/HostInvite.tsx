import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import Reveal from '../Reveal'
import Eyebrow from './Eyebrow'

/** Mời người có nhà cho thuê đăng ký làm chủ nhà. Người đã đăng nhập thì không cần lời mời này. */
export default function HostInvite() {
  const { user } = useAuth()
  if (user) return null
  return (
    <section className="border-t border-line bg-white">
      <Reveal className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-14 sm:flex-row sm:items-center sm:justify-between sm:py-20">
        <div>
          <Eyebrow align="left">Dành cho chủ nhà</Eyebrow>
          <h2 className="mt-3.5 font-display text-3xl text-balance text-navy-900 sm:text-[42px]">Bạn có nhà cho thuê?</h2>
          <p className="mt-3 max-w-xl text-muted">
            Đăng homestay miễn phí, tự đặt giá và lịch phòng, nhận đơn và trả lời khách ở một chỗ.
          </p>
        </div>
        <Link
          to="/register?role=host"
          className="shrink-0 self-start border border-navy-900 px-8 py-3.5 text-sm font-semibold uppercase tracking-[0.2em] text-navy-900 transition-colors hover:bg-navy-900 hover:text-white sm:self-auto"
        >
          Đăng homestay
        </Link>
      </Reveal>
    </section>
  )
}
