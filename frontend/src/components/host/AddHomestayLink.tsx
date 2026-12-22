import { Plus } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function AddHomestayLink() {
  return (
    <Link
      to="/host/homestays/new"
      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-navy-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-navy-700"
    >
      <Plus aria-hidden className="size-4" />
      Thêm homestay
    </Link>
  )
}
