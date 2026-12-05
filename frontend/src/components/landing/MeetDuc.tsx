import { MessageCircle } from 'lucide-react'
import DucAvatar from '../../chat/DucAvatar'
import { useDuc } from '../../chat/DucContext'
import Reveal from '../Reveal'

const SAMPLES = ['Homestay Đà Lạt view đồi cho 4 người, dưới 1 triệu', 'Hội An 2 đêm, có bữa sáng', 'Cuối tuần này đi đâu mát?']

/** Introduces Đức; each sample question opens his drawer with it. */
export default function MeetDuc() {
  const { ask } = useDuc()
  return (
    <section className="bg-mist-100">
      <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-16 sm:grid-cols-[auto_1fr] sm:py-20">
        <Reveal className="flex justify-center">
          <DucAvatar decorative size={112} />
        </Reveal>
        <Reveal delay={100}>
          <h2 className="font-display text-3xl text-navy-900 sm:text-4xl">Gặp Đức, hướng dẫn viên AI</h2>
          <p className="mt-2 max-w-2xl text-muted">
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
