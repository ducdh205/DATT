import { BedDouble, CircleCheck, Search } from 'lucide-react'
import { cx } from '../../lib/cx'
import Reveal from '../Reveal'
import Eyebrow from './Eyebrow'

const STEPS = [
  { icon: Search, title: 'Tìm hoặc hỏi Đức', text: 'Chọn điểm đến, ngày và số người, hoặc kể Đức nghe bạn muốn gì.' },
  { icon: BedDouble, title: 'Chọn phòng, xem tổng tiền', text: 'Thấy ngay còn phòng hay không, tổng tiền và chính sách hủy.' },
  { icon: CircleCheck, title: 'Chủ nhà xác nhận', text: 'Gửi đơn không mất phí, chủ nhà xác nhận là xong.' },
]

export default function Steps() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-14 sm:py-24">
      <Reveal className="text-center">
        <Eyebrow>Đơn giản</Eyebrow>
        <h2 className="mt-3.5 font-display text-3xl text-navy-900 sm:text-[42px]">Đặt phòng trong 3 bước</h2>
      </Reveal>
      <ol className="mt-8 grid border-t border-line sm:mt-11 sm:grid-cols-3">
        {STEPS.map((s, i) => (
          <Reveal
            as="li"
            key={s.title}
            delay={i * 70}
            className={cx('relative py-6 pl-16 sm:px-8 sm:pt-10 sm:pb-2', i < 2 && 'border-b border-line sm:border-r sm:border-b-0')}
          >
            <span aria-hidden className="absolute top-2 right-6 hidden font-display text-8xl leading-none text-mist-100 sm:block">
              {String(i + 1).padStart(2, '0')}
            </span>
            <span className="absolute top-6 left-0 flex size-11 items-center justify-center rounded-full border border-ocean-500 text-ocean-500 sm:relative sm:top-0 sm:mb-5">
              <s.icon aria-hidden className="size-5" strokeWidth={1.6} />
            </span>
            <h3 className="relative text-lg font-bold text-ink">{s.title}</h3>
            <p className="relative mt-2 text-sm text-muted">{s.text}</p>
          </Reveal>
        ))}
      </ol>
    </section>
  )
}
