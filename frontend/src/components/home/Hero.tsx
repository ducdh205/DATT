import { Sparkles } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import DucAvatar from '../../chat/DucAvatar'
import { useDuc } from '../../chat/DucContext'
import { HERO_IMAGE } from '../../lib/destinations'

/** Home page hero: a big photo, the tagline, and the "ask Đức" box that opens his drawer with the question. */
export default function Hero() {
  const { ask } = useDuc()
  const [q, setQ] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!q.trim()) return
    ask(q)
    setQ('')
  }

  return (
    <section className="relative isolate flex min-h-[420px] items-end overflow-hidden rounded-3xl bg-gradient-to-br from-navy-900 to-ocean-500">
      <img src={HERO_IMAGE} alt="" aria-hidden className="absolute inset-0 -z-10 size-full object-cover" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-navy-900/20 via-navy-900/40 to-navy-900/90" />
      <div className="w-full px-6 pb-8 pt-24 text-white sm:px-10">
        <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">Ở như người bản địa</h1>
        <p className="mt-2 max-w-xl text-mist-100/90">Homestay chọn lọc tại 8 điểm đến, từ Hà Giang đến Phú Quốc</p>
        <form onSubmit={submit} className="mt-6 flex max-w-2xl items-center gap-3 rounded-2xl border border-white/35 bg-white/15 p-2 pl-3 backdrop-blur-md">
          <DucAvatar decorative size={34} />
          <input
            aria-label="Câu hỏi cho Đức"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder='Hỏi Đức: "Homestay Đà Lạt view đồi cho 4 người, dưới 1 triệu…"'
            className="min-w-0 flex-1 bg-transparent text-sm text-white placeholder:text-mist-100/80 focus:outline-none sm:text-base"
          />
          <button type="submit" aria-label="Gửi câu hỏi" className="flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-mist-100">
            <Sparkles aria-hidden className="size-4" strokeWidth={1.8} />
            <span className="hidden sm:inline">Tìm cùng Đức</span>
          </button>
        </form>
      </div>
    </section>
  )
}
