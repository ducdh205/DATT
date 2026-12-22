import { ExternalLink, MapPin, Star } from 'lucide-react'
import { formatRating, reviewedRating } from '../../lib/format'
import type { Homestay } from '../../lib/types'

/** Tên, địa chỉ và điểm đánh giá của homestay. */
export default function DetailHeader({ homestay }: { homestay: Homestay }) {
  const rating = reviewedRating(homestay)
  const address = [homestay.address, homestay.district, homestay.province].filter(Boolean).join(', ')
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
      <div className="min-w-0 space-y-2">
        <h1 className="font-display text-3xl text-navy-900 sm:text-4xl">{homestay.name}</h1>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ink">
          <span className="flex items-center gap-1.5">
            <MapPin aria-hidden className="size-4 shrink-0 text-navy-700" strokeWidth={1.8} />
            {address}
          </span>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 text-sm font-semibold text-ocean-500 hover:underline"
          >
            Xem bản đồ
            <ExternalLink aria-hidden className="size-3.5" strokeWidth={1.8} />
          </a>
        </p>
      </div>
      <p className="flex items-center gap-1.5 text-ink">
        <Star aria-hidden className="size-5 fill-ocean-500 text-ocean-500" strokeWidth={1.8} />
        {rating != null ? (
          <>
            <b className="text-lg">{formatRating(rating)}</b>
            <span className="text-muted">({homestay.reviewCount} đánh giá)</span>
          </>
        ) : (
          <b>Mới</b>
        )}
      </p>
    </div>
  )
}
