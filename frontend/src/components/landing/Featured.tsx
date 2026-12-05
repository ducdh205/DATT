import { useQuery } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../../lib/api'
import { pickFeatured } from '../../lib/featured'
import { SEARCH_PATH } from '../../lib/routes'
import type { RoomSearchItem } from '../../lib/types'
import Reveal from '../Reveal'
import RoomTile from '../RoomTile'

/** Up to 6 best-rated rooms, one per homestay. Hidden when the search fails or returns nothing. */
export default function Featured() {
  const rooms = useQuery({
    queryKey: ['rooms', 'featured'],
    queryFn: () => apiFetch<RoomSearchItem[]>('/rooms/search?limit=30', { auth: false }),
  })
  const picks = rooms.data ? pickFeatured(rooms.data.data, 6) : []
  if (rooms.isError || (rooms.data && picks.length === 0)) return null

  return (
    <section className="mx-auto max-w-6xl px-4 pb-16 sm:pb-20">
      <Reveal className="flex items-end justify-between gap-4">
        <h2 className="font-display text-3xl text-navy-900 sm:text-4xl">Được yêu thích</h2>
        <Link to={SEARCH_PATH} className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-ocean-500 hover:underline">
          Xem tất cả <ArrowRight aria-hidden className="size-4" strokeWidth={1.8} />
        </Link>
      </Reveal>
      <div className="mt-8 grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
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
    </section>
  )
}
