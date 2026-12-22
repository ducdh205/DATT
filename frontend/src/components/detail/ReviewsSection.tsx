import { useInfiniteQuery } from '@tanstack/react-query'
import { Star } from 'lucide-react'
import { apiFetch } from '../../lib/api'
import { formatDate, formatRating, ratingLabel } from '../../lib/format'
import { queryKeys } from '../../lib/queryKeys'
import type { HomestayReview, ReviewsMeta } from '../../lib/types'
import ClampText from './ClampText'

const STARS = ['5', '4', '3', '2', '1'] as const

function Stars({ n }: { n: number }) {
  return (
    <span aria-label={`${n} sao`} className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} aria-hidden className={i <= n ? 'size-4 fill-ocean-500 text-ocean-500' : 'size-4 text-line'} strokeWidth={1.8} />
      ))}
    </span>
  )
}

function ReviewCard({ r }: { r: HomestayReview }) {
  return (
    <article className="space-y-2 rounded-2xl border border-line bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-ink">{r.guestName}</p>
          <p className="text-xs text-muted">{r.roomName}</p>
        </div>
        <p className="shrink-0 text-xs text-faint">{formatDate(r.createdAt)}</p>
      </div>
      <Stars n={r.rating} />
      <ClampText text={r.comment} max={320} clamp="line-clamp-5" className="text-sm" />
      {r.hostReply && (
        <div className="rounded-xl bg-canvas p-3 text-sm">
          <p className="font-semibold text-navy-900">Chủ nhà trả lời</p>
          <ClampText text={r.hostReply} max={320} clamp="line-clamp-5" />
        </div>
      )}
    </article>
  )
}

/** "Đánh giá": the score with its label, how many reviews gave each star, and the reviews 6 at a time. */
export default function ReviewsSection({ homestayId, rating, reviewCount }: { homestayId: number; rating: number | null; reviewCount: number }) {
  const hasReviews = rating != null && reviewCount > 0
  const pages = useInfiniteQuery({
    queryKey: queryKeys.homestayReviews(homestayId),
    queryFn: async ({ pageParam }) => {
      const res = await apiFetch<HomestayReview[]>(`/homestays/${homestayId}/reviews?page=${pageParam}&limit=6`, { auth: false })
      return { data: res.data, meta: res.meta as ReviewsMeta }
    },
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.page * last.meta.limit < last.meta.total ? last.meta.page + 1 : undefined),
    enabled: hasReviews,
  })

  if (!hasReviews) return <p className="text-muted">Chưa có đánh giá — hãy là người đầu tiên sau khi ở.</p>

  const reviews = pages.data?.pages.flatMap((p) => p.data) ?? []
  const distribution = pages.data?.pages[0]?.meta.distribution
  const counted = distribution ? STARS.reduce((sum, s) => sum + distribution[s], 0) : 0

  return (
    <div className="space-y-6">
      <div className="grid gap-6 sm:grid-cols-2 sm:items-center">
        <div className="flex items-center gap-4">
          <p className="flex size-24 shrink-0 items-center justify-center rounded-2xl bg-mist-100 text-4xl font-bold text-navy-900">{formatRating(rating)}</p>
          <div>
            <p className="font-display text-2xl text-navy-900">{ratingLabel(rating)}</p>
            <p className="text-sm text-muted">{reviewCount} đánh giá từ khách đã ở</p>
          </div>
        </div>
        {distribution && (
          <ul aria-label="Phân bố số sao" className="space-y-1.5">
            {STARS.map((s) => (
              <li key={s} className="flex items-center gap-3 text-sm">
                <span className="w-10 shrink-0 text-muted">{s} sao</span>
                <span aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-mist-100">
                  <span className="block h-full rounded-full bg-ocean-500" style={{ width: `${counted ? (distribution[s] / counted) * 100 : 0}%` }} />
                </span>
                <span className="w-6 shrink-0 text-right tabular-nums text-ink">{distribution[s]}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {pages.isLoading && <p className="text-sm text-muted">Đang tải đánh giá...</p>}
      {pages.isError && <p className="text-sm text-muted">Chưa tải được đánh giá, bạn thử lại sau nhé.</p>}
      {reviews.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          {reviews.map((r) => (
            <ReviewCard key={r.id} r={r} />
          ))}
        </div>
      )}
      {pages.hasNextPage && (
        <button
          type="button"
          disabled={pages.isFetchingNextPage}
          onClick={() => pages.fetchNextPage()}
          className="text-sm font-semibold text-ocean-500 underline-offset-2 hover:underline disabled:opacity-60"
        >
          Hiển thị thêm
        </button>
      )}
    </div>
  )
}
