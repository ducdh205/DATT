import { SearchX } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ApiError, errorMessage } from '../../lib/api'
import { cx } from '../../lib/cx'
import { SEARCH_PATH } from '../../lib/routes'
import { Button } from '../ui'

/** Các khối xám hiện trong lúc chờ dữ liệu. */
export function LoadingPage() {
  const block = 'rounded-3xl bg-mist-100'
  return (
    <div role="status" aria-label="Đang tải" className="animate-pulse space-y-6">
      <div className={cx(block, 'h-64 sm:h-96')} />
      <div className={cx(block, 'h-10 w-2/3 sm:w-1/3')} />
      <div className="grid gap-8 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <div className={cx(block, 'h-36')} />
          <div className={cx(block, 'h-36')} />
        </div>
        <div className={cx(block, 'h-80')} />
      </div>
    </div>
  )
}

/** Không có homestay này (link sai, đã ẩn hoặc xóa), hoặc server không trả lời. */
export function LoadProblem({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const missing = error instanceof ApiError && (error.status === 404 || error.status === 400)
  return (
    <div className="mx-auto max-w-md space-y-4 py-16 text-center">
      <span className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-mist-100 text-navy-900">
        <SearchX aria-hidden className="size-8" strokeWidth={1.6} />
      </span>
      <h1 className="font-display text-2xl font-bold text-navy-900">{missing ? 'Không tìm thấy homestay này' : errorMessage(error)}</h1>
      {missing ? (
        <>
          <p className="text-muted">Có thể đường dẫn bị sai hoặc homestay đã ngừng nhận khách.</p>
          <Link to={SEARCH_PATH} className="inline-block rounded-xl bg-navy-900 px-5 py-3 text-sm font-semibold text-white hover:bg-navy-700">
            Tìm homestay khác
          </Link>
        </>
      ) : (
        <Button onClick={onRetry}>Thử lại</Button>
      )}
    </div>
  )
}
