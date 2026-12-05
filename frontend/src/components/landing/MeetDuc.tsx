import { MessageCircle } from 'lucide-react'
import DucAvatar from '../../chat/DucAvatar'
import { useDuc } from '../../chat/DucContext'
import { DESTINATIONS } from '../../lib/destinations'
import Reveal from '../Reveal'
import SafeImage from '../SafeImage'
import Eyebrow from './Eyebrow'

const SAMPLES = ['Homestay Đà Lạt view đồi cho 4 người, dưới 1 triệu', 'Hội An 2 đêm, có bữa sáng', 'Cuối tuần này đi đâu mát?']
const PHOTO = DESTINATIONS.find((d) => d.province === 'Hội An')!.image

/** Introduces Đức beside a framed photo; each sample question opens his drawer with it. */
export default function MeetDuc() {
  const { ask } = useDuc()
  return (
    <section className="overflow-hidden bg-mist-100">
      <div className="mx-auto grid max-w-6xl items-center gap-14 px-4 py-20 sm:grid-cols-[1fr_1.2fr] sm:py-24">
        <Reveal className="relative mx-4 sm:mx-0">
          <div aria-hidden className="absolute inset-0 -translate-x-4 translate-y-4 border border-mist-300" />
          <SafeImage src={PHOTO} alt="" className="relative h-72 sm:h-[360px]" />
          <span className="absolute -right-4 -bottom-6 flex size-24 items-center justify-center rounded-full border-4 border-mist-100 bg-white shadow-lg sm:-right-7">
            <DucAvatar decorative size={80} />
          </span>
        </Reveal>
        <Reveal delay={100}>
          <Eyebrow align="left">Trợ lý riêng</Eyebrow>
          <h2 className="mt-3.5 font-display text-3xl text-navy-900 sm:text-[42px]">Gặp Đức, hướng dẫn viên AI</h2>
          <p className="mt-3 max-w-2xl text-muted">
            Chưa biết đi đâu? Cứ hỏi Đức như hỏi một người bạn địa phương. Đức tìm phòng hợp ngày, số người và túi tiền, rồi giúp bạn đặt luôn.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            {SAMPLES.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => ask(q)}
                className="inline-flex items-center gap-2 rounded-full border border-silver-200 bg-white px-4 py-2 text-sm text-navy-900 shadow-sm transition hover:-translate-y-0.5 hover:border-ocean-500 hover:shadow-md"
              >
                <MessageCircle aria-hidden className="size-4 text-ocean-500" strokeWidth={1.8} />
                {q}
              </button>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  )
}
