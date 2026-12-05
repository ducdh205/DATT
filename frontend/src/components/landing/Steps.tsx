import { BedDouble, CircleCheck, Search } from 'lucide-react'
import Reveal from '../Reveal'

const STEPS = [
  { icon: Search, title: 'Tìm hoặc hỏi Đức', text: 'Chọn điểm đến, ngày và số người, hoặc kể Đức nghe bạn muốn gì.' },
  { icon: BedDouble, title: 'Chọn phòng, xem tổng tiền', text: 'Thấy ngay còn phòng hay không, tổng tiền và chính sách hủy.' },
  { icon: CircleCheck, title: 'Chủ nhà xác nhận', text: 'Gửi đơn không mất phí, chủ nhà xác nhận là xong.' },
]

export default function Steps() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
      <Reveal>
        <h2 className="font-display text-3xl text-navy-900 sm:text-4xl">Đặt phòng trong 3 bước</h2>
      </Reveal>
      <ol className="mt-8 grid gap-4 sm:grid-cols-3">
        {STEPS.map((s, i) => (
          <Reveal as="li" key={s.title} delay={i * 70} className="rounded-2xl border border-line bg-white p-6">
            <span className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-xl bg-navy-900 text-white">
                <s.icon aria-hidden className="size-5" strokeWidth={1.8} />
              </span>
              <span className="text-sm font-bold text-ocean-500">Bước {i + 1}</span>
            </span>
            <h3 className="mt-4 text-lg font-bold text-ink">{s.title}</h3>
            <p className="mt-1 text-sm text-muted">{s.text}</p>
          </Reveal>
        ))}
      </ol>
    </section>
  )
}
