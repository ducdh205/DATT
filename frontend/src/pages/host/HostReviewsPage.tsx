import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ListFrame } from '../../components/admin/shared'
import { useAdminList } from '../../components/admin/useAdmin'
import FilterTabs from '../../components/host/FilterTabs'
import ReviewReply from '../../components/host/ReviewReply'
import { Card, PageTitle, Select } from '../../components/ui'
import { apiFetch } from '../../lib/api'
import { cx } from '../../lib/cx'
import { formatDate } from '../../lib/format'
import { queryKeys } from '../../lib/queryKeys'
import type { Homestay, HostReview } from '../../lib/types'

function ReviewCard({ review }: { review: HostReview }) {
  return (
    <Card className="space-y-2 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p>
          <span className={cx('font-semibold tabular-nums', review.rating <= 2 ? 'text-rose-700' : 'text-amber-600')}>{review.rating} ★</span>{' '}
          <span className="text-base font-semibold text-navy-900">{review.guestName}</span>
        </p>
        <p className="text-xs text-muted">
          <Link to={`/host/bookings?code=${review.bookingCode}`} className="font-mono text-ocean-500 hover:underline">
            {review.bookingCode}
          </Link>{' '}
          · {formatDate(review.createdAt)}
        </p>
      </div>
      <p className="text-muted">
        {review.homestay.name} · {review.roomName}
      </p>
      <p className="whitespace-pre-line text-ink [overflow-wrap:anywhere]">{review.comment}</p>
      <ReviewReply review={review} />
    </Card>
  )
}

/** /host/reviews: khách viết gì về các homestay của mình, và trả lời họ. */
export default function HostReviewsPage() {
  const list = useAdminList<HostReview>('/host/reviews', ['unanswered', 'rating', 'homestayId'])
  const { filters, setFilters } = list
  const homestays = useQuery({ queryKey: queryKeys.hostHomestays, queryFn: () => apiFetch<Homestay[]>('/host/homestays') }).data?.data ?? []

  return (
    <div>
      <PageTitle>Đánh giá của khách</PageTitle>
      <FilterTabs
        label="Trả lời"
        options={[
          { value: '', label: 'Tất cả' },
          { value: 'true', label: 'Chưa trả lời' },
        ]}
        value={filters.unanswered}
        onChange={(unanswered) => setFilters({ unanswered })}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-[15rem_11rem]">
        <Select aria-label="Homestay" value={filters.homestayId} onChange={(e) => setFilters({ homestayId: e.target.value })}>
          <option value="">Tất cả homestay</option>
          {homestays.map((homestay) => (
            <option key={homestay.id} value={homestay.id}>
              {homestay.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Số sao" value={filters.rating} onChange={(e) => setFilters({ rating: e.target.value })}>
          <option value="">Mọi số sao</option>
          {[5, 4, 3, 2, 1].map((stars) => (
            <option key={stars} value={stars}>
              {stars} sao
            </option>
          ))}
        </Select>
      </div>
      <ListFrame list={list} unit="đánh giá" empty={list.filtered ? 'Không có đánh giá nào phù hợp.' : 'Chưa có đánh giá nào. Khách ở xong sẽ đánh giá được.'}>
        {(reviews) => (
          <div className="space-y-3">
            {reviews.map((review) => (
              <ReviewCard key={review.id} review={review} />
            ))}
          </div>
        )}
      </ListFrame>
    </div>
  )
}
