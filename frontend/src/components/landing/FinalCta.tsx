import { Link } from 'react-router-dom'
import { SEARCH_PATH } from '../../lib/routes'
import Reveal from '../Reveal'
import Eyebrow from './Eyebrow'

export default function FinalCta() {
  return (
    <section className="relative isolate overflow-hidden bg-navy-900">
      <div aria-hidden className="wave-pattern absolute inset-0 -z-10" />
      <Reveal className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 py-14 text-center sm:py-24">
        <Eyebrow light>Sẵn sàng?</Eyebrow>
        <h2 className="font-display text-3xl text-balance text-white sm:text-[42px]">Hành trình tiếp theo của bạn</h2>
        <p className="max-w-xl text-mist-100/85">Chọn một điểm đến, phần còn lại để Đức lo.</p>
        <Link
          to={SEARCH_PATH}
          className="mt-4 border border-white px-8 py-3.5 text-sm font-semibold uppercase tracking-[0.2em] text-white transition-colors hover:bg-white hover:text-navy-900"
        >
          Bắt đầu tìm
        </Link>
      </Reveal>
    </section>
  )
}
