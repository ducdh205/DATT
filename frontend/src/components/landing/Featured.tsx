import { useQuery } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../../lib/api'
import { pickFeatured } from '../../lib/featured'
import { SEARCH_PATH } from '../../lib/routes'
import type { RoomSearchItem } from '../../lib/types'
import Reveal from '../Reveal'
import RoomTile from '../RoomTile'
import Eyebrow from './Eyebrow'

/** Up to 6 best-rated rooms, one per homestay. Hidden when the search fails or returns nothing. */
export default function Featured() {
  const rooms = useQuery({
    queryKey: ['rooms', 'featured'],
    queryFn: () => apiFetch<RoomSearchItem[]>('/rooms/search?limit=30', { auth: false }),
  })
  const picks = rooms.data ? pickFeatured(rooms.data.data, 6) : []
  if (rooms.isError || (rooms.data && picks.length === 0)) return null

  return (
    <section className="border-t border-line bg-white">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:py-24">
        <Reveal className="text-center">
          <Eyebrow>Gợi ý cho bạn</Eyebrow>
          <h2 className="mt-3.5 font-display text-3xl text-navy-900 sm:text-[42px]">Được yêu thích</h2>
        </Reveal>
        <div className="mt-11 grid gap-x-7 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.isLoading &&
            Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="animate-pulse space-y-3">
                <div className="aspect-[4/3] rounded-2xl bg-mist-100" />
                <div className="h-4 w-2/3 rounded bg-mist-100" />
              </div>
            ))}
          {picks.map((r, i) => (
            <Reveal key={r.id} delay={i * 70}>
              <RoomTile room={r} href={`/homestays/${r.homestay.id}#room-${r.id}`} />
            </Reveal>
          ))}
        </div>
        <p className="mt-10 text-center">
          <Link to={SEARCH_PATH} className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.2em] text-ocean-500 hover:underline">
            Xem tất cả <ArrowRight aria-hidden className="size-4" strokeWidth={1.8} />
          </Link>
        </p>
      </div>
    </section>
  )
}
