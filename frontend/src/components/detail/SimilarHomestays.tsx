import { useQuery } from '@tanstack/react-query'
import { Star } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { apiFetch } from '../../lib/api'
import { formatRating, formatVnd, reviewedRating } from '../../lib/format'
import { queryKeys } from '../../lib/queryKeys'
import type { SimilarHomestay } from '../../lib/types'
import SafeImage from '../SafeImage'

function Card({ h }: { h: SimilarHomestay }) {
  const rating = reviewedRating(h)
  const { search } = useLocation() // the chosen dates and guests come along
  return (
    <Link to={`/homestays/${h.id}${search}`} className="group block w-64 shrink-0 snap-start lg:w-auto">
      <SafeImage
        src={h.coverImage}
        alt={h.name}
        className="aspect-[4/3] rounded-2xl [&_img]:transition-transform [&_img]:duration-300 group-hover:[&_img]:scale-[1.03]"
      />
      <div className="mt-3 space-y-1">
        <h3 className="line-clamp-1 font-semibold text-ink group-hover:text-ocean-500">{h.name}</h3>
        <p className="flex items-center gap-1 truncate text-sm text-muted">
          <Star aria-hidden className="size-3.5 shrink-0 fill-ocean-500 text-ocean-500" strokeWidth={1.8} />
          {rating != null ? `${formatRating(rating)} (${h.reviewCount})` : 'Mới'}
          <span aria-hidden>·</span>
          {[h.district, h.province].filter(Boolean).join(', ')}
        </p>
        <p className="text-sm text-muted">
          Chỉ từ <span className="text-base font-bold text-navy-900">{formatVnd(h.minPrice)}</span> / đêm
        </p>
      </div>
    </Link>
  )
}

/** "Mọi người cũng xem": other homestays in the same province. Nothing at all when there are none. */
export default function SimilarHomestays({ homestayId }: { homestayId: number }) {
  const similar = useQuery({
    queryKey: queryKeys.similarHomestays(homestayId),
    queryFn: () => apiFetch<SimilarHomestay[]>(`/homestays/${homestayId}/similar`, { auth: false }),
  })
  const items = similar.data?.data ?? []
  if (items.length === 0) return null
  return (
    <section className="space-y-4">
      <h2 className="font-display text-2xl text-navy-900">Mọi người cũng xem</h2>
      <div className="-mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
        {items.map((h) => (
          <Card key={h.id} h={h} />
        ))}
      </div>
    </section>
  )
}
