import type { ReactNode } from 'react'
import type { Meta } from '../../lib/types'
import { Button, Card, QueryStatus } from '../ui'

/** "‹ Trước · Trang 2/5 · Sau ›" under an admin table; hidden when everything fits on one page. */
export function Pager({ meta, page, onPage }: { meta?: Meta; page: number; onPage: (p: number) => void }) {
  if (!meta) return null
  const pages = Math.max(1, Math.ceil(meta.total / meta.limit))
  if (pages <= 1) return null
  return (
    <div className="mt-4 flex items-center justify-end gap-2 text-sm text-muted">
      <Button variant="ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        ‹ Trước
      </Button>
      <span>
        Trang {page}/{pages}
      </span>
      <Button variant="ghost" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Sau ›
      </Button>
    </div>
  )
}

/** Loading/error, `empty` when there are no rows, otherwise the rows in a table under `headers` ('' = unlabeled column). */
export function AdminTable<T>({
  list,
  empty,
  headers,
  children,
}: {
  list: { isLoading: boolean; isError: boolean; error: unknown; data?: { data: T[] } }
  empty: string
  headers: string[]
  children: (rows: T[]) => ReactNode
}) {
  const rows = list.data?.data
  return (
    <>
      <QueryStatus query={list} />
      {rows && rows.length === 0 && <p className="text-muted">{empty}</p>}
      {rows && rows.length > 0 && (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                {headers.map((h, i) => (h ? <th key={i} className="p-3 font-medium">{h}</th> : <th key={i} className="p-3" />))}
              </tr>
            </thead>
            <tbody className="divide-y divide-mist-100">{children(rows)}</tbody>
          </table>
        </Card>
      )}
    </>
  )
}
