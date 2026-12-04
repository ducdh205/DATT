import { Link } from 'react-router-dom'
import DucAvatar from '../chat/DucAvatar'

/** Not-found / not-yet-built page: a sorry Đức and the way home. */
export default function ComingSoon({ title }: { title: string }) {
  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center">
      <DucAvatar mood="sorry" size={112} />
      <h1 className="font-display text-3xl font-bold text-navy-900">{title}</h1>
      <p className="max-w-md text-muted">Mình tìm mãi mà không thấy trang này. Mình đưa bạn về trang chủ nhé?</p>
      <Link to="/" className="rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy-700">
        Về trang chủ
      </Link>
    </div>
  )
}
