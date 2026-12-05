import { Link } from 'react-router-dom'
import { SEARCH_PATH } from '../../lib/routes'
import Reveal from '../Reveal'

export default function FinalCta() {
  return (
    <section className="bg-gradient-to-br from-navy-900 to-navy-700">
      <Reveal className="mx-auto flex max-w-6xl flex-col items-center gap-5 px-4 py-16 text-center sm:py-20">
        <h2 className="font-display text-3xl text-white sm:text-4xl">Hành trình tiếp theo của bạn</h2>
        <p className="max-w-xl text-mist-100/85">Một căn nhà ấm, một chủ nhà hiếu khách, và cả một vùng đất để khám phá.</p>
        <Link to={SEARCH_PATH} className="rounded-xl bg-white px-6 py-3 font-semibold text-navy-900 transition hover:-translate-y-0.5 hover:bg-mist-100">
          Bắt đầu tìm
        </Link>
      </Reveal>
    </section>
  )
}
