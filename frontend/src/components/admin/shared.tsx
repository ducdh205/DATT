import { Search, X } from 'lucide-react'
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { cx } from '../../lib/cx'
import { Alert, Button, Card, Input, QueryStatus } from '../ui'
import type { AdminList, Notice } from './useAdmin'

/** "‹ Trước · 2/5 · Sau ›" under a list; nothing when everything fits on one page. */
function Pager({ total, limit, page, onPage }: { total: number; limit: number; page: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / limit))
  if (pages === 1 && page === 1) return null
  return (
    <div className="mt-4 flex items-center justify-center gap-2 text-sm text-muted">
      <Button variant="ghost" disabled={page <= 1} onClick={() => onPage(Math.min(page - 1, pages))}>
        ‹ Trước
      </Button>
      <span className="tabular-nums">
        {page}/{pages}
      </span>
      <Button variant="ghost" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Sau ›
      </Button>
    </div>
  )
}

/** Small row button. `danger` only turns rose on hover, so a column of them doesn't shout. */
export function RowAction({ danger, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { danger?: boolean }) {
  return (
    <button
      className={cx(
        'whitespace-nowrap rounded-lg border border-silver-200 px-3 py-1 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        danger ? 'text-muted hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700' : 'text-navy-900 hover:bg-mist-100',
        className,
      )}
      {...p}
    />
  )
}

/** The normal state of a row ("Hoạt động", "Đang đăng"): a quiet dot, so the badges of unusual states stand out. */
export function NormalState({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-muted">
      <span aria-hidden className="size-1.5 rounded-full bg-emerald-500" />
      {children}
    </span>
  )
}

/** Search box that waits for a pause in typing before calling `onSearch`. */
export function SearchInput({ value, onSearch, label, placeholder, className }: { className?: string; value: string; onSearch: (q: string) => void; label: string; placeholder: string }) {
  const [text, setText] = useState(value)
  const sent = useRef(value)
  useEffect(() => {
    if (value === sent.current) return
    sent.current = value // changed from outside: filters cleared, or a link
    setText(value)
  }, [value])
  useEffect(() => {
    const q = text.trim()
    if (q === sent.current) return
    const timer = setTimeout(() => {
      sent.current = q
      onSearch(q)
    }, 300)
    return () => clearTimeout(timer)
  }, [text, onSearch])
  return (
    <span className={cx('relative block', className)}>
      <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
      <Input type="search" className="pl-9" aria-label={label} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />
    </span>
  )
}

/** Around every admin list: result count and "Xóa lọc" above, loading/error/empty states, page arrows below. */
export function ListFrame<T>({ list, unit, empty, children }: { list: AdminList<T>; unit: string; empty: string; children: (rows: T[]) => ReactNode }) {
  const { query, page, setPage, filtered, clear } = list
  const rows = query.data?.data
  const meta = query.data?.meta
  return (
    <>
      <div className="mb-2 flex min-h-6 items-center gap-3 text-sm text-muted">
        {meta && !query.isError && (
          <span>
            <span className="font-semibold tabular-nums text-navy-900">{meta.total.toLocaleString('vi-VN')}</span> {unit}
          </span>
        )}
        {filtered && (
          <button type="button" onClick={clear} className="inline-flex items-center gap-1 font-medium text-navy-700 hover:underline">
            <X aria-hidden className="size-3.5" /> Xóa lọc
          </button>
        )}
      </div>
      <QueryStatus query={query} />
      {rows && !query.isError && (
        <div className={cx('transition-opacity', query.isPlaceholderData && 'opacity-60')}>
          {rows.length === 0 ? <Card className="py-10 text-center text-muted">{empty}</Card> : children(rows)}
        </div>
      )}
      {meta && !query.isError && <Pager total={meta.total} limit={meta.limit} page={page} onPage={setPage} />}
    </>
  )
}

/** Below `lg` each table row becomes a small card: its cells wrap, and a cell can take a full line with `max-lg:basis-full`. */
const STACKED =
  'max-lg:block max-lg:[&_tbody]:block max-lg:[&_tr]:flex max-lg:[&_tr]:flex-wrap max-lg:[&_tr]:items-center max-lg:[&_tr]:gap-x-3 max-lg:[&_tr]:gap-y-1 max-lg:[&_tr]:p-4'

/** A ListFrame whose rows (`<tr>`) go in a table under `headers` ('' = unlabeled column). */
export function AdminTable<T>({ headers, children, ...frame }: { list: AdminList<T>; unit: string; empty: string; headers: string[]; children: (rows: T[]) => ReactNode }) {
  return (
    <ListFrame {...frame}>
      {(rows) => (
        <div className="overflow-x-auto rounded-2xl border border-line bg-white shadow-[0_4px_20px_-8px_rgba(11,42,91,0.12)]">
          <table className={cx('w-full text-left text-sm lg:[&_td]:px-4 lg:[&_td]:py-2.5', STACKED)}>
            <thead className="border-b border-line bg-canvas text-xs text-muted max-lg:hidden">
              <tr>
                {headers.map((h, i) => (h ? <th key={i} className="whitespace-nowrap px-4 py-2.5 font-medium">{h}</th> : <td key={i} />))}
              </tr>
            </thead>
            <tbody className="divide-y divide-mist-100">{children(rows)}</tbody>
          </table>
        </div>
      )}
    </ListFrame>
  )
}

/** Result of the last action, floating at the bottom so it is seen from any row. Success goes away by itself. */
export function Toast({ notice, onClose }: { notice: Notice | null; onClose: () => void }) {
  useEffect(() => {
    if (notice?.tone !== 'success') return
    const timer = setTimeout(onClose, 4000)
    return () => clearTimeout(timer)
  }, [notice, onClose])
  if (!notice) return null
  return (
    <div className="fixed bottom-6 left-4 right-20 z-50 mx-auto w-fit shadow-lg sm:right-4">
      <Alert tone={notice.tone}>
        <span className="flex items-center gap-3">
          {notice.text}
          <button type="button" aria-label="Đóng thông báo" onClick={onClose} className="opacity-60 hover:opacity-100">
            <X aria-hidden className="size-4" />
          </button>
        </span>
      </Alert>
    </div>
  )
}
