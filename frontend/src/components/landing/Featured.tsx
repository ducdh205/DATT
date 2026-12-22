import { useQueries } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../../lib/api'
import { DESTINATIONS } from '../../lib/destinations'
import { pickFeatured } from '../../lib/featured'
import { filtersToQuery } from '../../lib/filters'
import { queryKeys } from '../../lib/queryKeys'
import { SEARCH_PATH } from '../../lib/routes'
import type { RoomSearchItem } from '../../lib/types'
import Reveal from '../Reveal'
import RoomTile from '../RoomTile'
import Eyebrow from './Eyebrow'

/** The best-rated room of each province, skipping photos already used so no two tiles look the same. */
function bestPerProvince(lists: RoomSearchItem[][]): RoomSearchItem[] {
  const photos = new Set<string | null | undefined>()
  return lists.flatMap((rooms) => {
    const best = pickFeatured(rooms, rooms.length)
    const pick = best.find((r) => !photos.has(r.coverImage)) ?? best[0]
    if (!pick) return []
    photos.add(pick.coverImage)
    return [pick]
  })
}

/** The best-rated room of each province, then the 6 best of those. Hidden when nothing could be loaded. */
export default function Featured() {
  // One query per province: the search lists rooms by id, so a single page would only hold the first province.
  const { picks, loading } = useQueries({
    queries: DESTINATIONS.map(({ province }) => ({
      queryKey: queryKeys.featuredRooms(province),
      queryFn: () => apiFetch<RoomSearchItem[]>(`/rooms/search?${filtersToQuery({ province })}&limit=20`, { auth: false }),
      staleTime: 5 * 60_000,
    })),
    combine: (results) => ({
      picks: pickFeatured(bestPerProvince(results.map((r) => r.data?.data ?? [])), 6),
      loading: results.some((r) => r.isLoading),
    }),
  })
  if (!loading && picks.length === 0) return null

  // Phones: one row to swipe. From sm up: a grid.
  const row = 'mt-8 -mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:mt-11 sm:grid sm:grid-cols-2 sm:gap-x-7 sm:gap-y-9 sm:overflow-visible sm:px-0 lg:grid-cols-3'
  const cell = 'w-72 shrink-0 snap-start sm:w-auto'
  return (
    <section className="bg-white">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:py-24">
        <Reveal className="text-center">
          <Eyebrow>Gợi ý cho bạn</Eyebrow>
          <h2 className="mt-3.5 font-display text-3xl text-navy-900 sm:text-[42px]">Được yêu thích</h2>
        </Reveal>
        <div className={row}>
          {loading
            ? Array.from({ length: 3 }, (_, i) => (
                <div key={i} className={`${cell} animate-pulse space-y-3`}>
                  <div className="aspect-[4/3] rounded-2xl bg-mist-100" />
                  <div className="h-4 w-2/3 rounded bg-mist-100" />
                </div>
              ))
            : picks.map((r, i) => (
                <Reveal key={r.id} delay={i * 70} className={cell}>
                  <RoomTile room={r} href={`/homestays/${r.homestay.id}#room-${r.id}`} />
                </Reveal>
              ))}
        </div>
        <p className="mt-8 text-center sm:mt-10">
          <Link to={SEARCH_PATH} className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.2em] text-ocean-500 hover:underline">
            Xem tất cả <ArrowRight aria-hidden className="size-4" strokeWidth={1.8} />
          </Link>
        </p>
      </div>
    </section>
  )
}
