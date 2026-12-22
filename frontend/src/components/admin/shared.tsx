import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cx } from '../../lib/cx'
import type { Meta } from '../../lib/types'
import { Button, Card, QueryStatus } from '../ui'

/** "42 kết quả · ‹ Trước · 2/5 · Sau ›" under an admin table; the arrows only when there is more than one page. */
export function Pager({ meta, page, onPage }: { meta?: Meta; page: number; onPage: (p: number) => void }) {
  if (!meta || meta.total === 0) return null
  const pages = Math.max(1, Math.ceil(meta.total / meta.limit))
  return (
    <div className="mt-4 flex items-center justify-between gap-2 text-sm text-muted">
      <span>{meta.total.toLocaleString('vi-VN')} kết quả</span>
      {pages > 1 && (
        <div className="flex items-center gap-2">
          <Button variant="ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            ‹ Trước
          </Button>
          <span className="tabular-nums">
            {page}/{pages}
          </span>
          <Button variant="ghost" disabled={page >= pages} onClick={() => onPage(page + 1)}>
            Sau ›
          </Button>
        </div>
      )}
    </div>
  )
}

/**
 * Small row button. `danger` is outlined in rose rather than solid, so a column of them
 * doesn't shout; the action itself still asks for a reason before anything happens.
 */
export function RowAction({ danger, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { danger?: boolean }) {
  return (
    <button
      className={cx(
        'whitespace-nowrap rounded-lg border px-3 py-1 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        danger ? 'border-rose-200 text-rose-700 hover:bg-rose-50' : 'border-silver-200 text-navy-900 hover:bg-mist-100',
        className,
      )}
      {...p}
    />
  )
}

/** Loading/error, `empty` when there are no rows, otherwise the rows in a table under `headers` ('' = unlabeled column). */
export function AdminTable<T>({
  list,
  empty,
  headers,
  children,
}: {
  list: { isLoading: boolean; isError: boolean; error: unknown; isFetching?: boolean; data?: { data: T[] } }
  empty: string
  headers: string[]
  children: (rows: T[]) => ReactNode
}) {
  const rows = list.data?.data
  return (
    <>
      <QueryStatus query={list} />
      {rows && rows.length === 0 && <Card className="py-10 text-center text-muted">{empty}</Card>}
      {rows && rows.length > 0 && (
        <Card className={cx('overflow-x-auto p-0 transition-opacity', list.isFetching && 'opacity-60')}>
          <table className="w-full text-left text-sm [&_td]:align-middle">
            <thead className="border-b border-line bg-canvas text-xs text-muted">
              <tr>
                {headers.map((h, i) => (h ? <th key={i} className="whitespace-nowrap px-3 py-2.5 font-medium">{h}</th> : <th key={i} className="px-3 py-2.5" />))}
              </tr>
            </thead>
            <tbody className="divide-y divide-mist-100">{children(rows)}</tbody>
          </table>
        </Card>
      )}
    </>
  )
}
