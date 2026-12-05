import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { apiFetch, errorMessage } from '../../lib/api'
import type { Meta } from '../../lib/types'
import { Button } from '../ui'

export const ADMIN_PAGE_SIZE = 20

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

/**
 * POST an admin action (lock, hide, cancel…) and refresh every admin query (lists and the stats badge).
 * `error` holds the backend message of the last failed action, for a PageAlert.
 */
export function useAdminAction() {
  const qc = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const m = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: unknown }) => apiFetch(path, { method: 'POST', json: body ?? {} }),
    onMutate: () => setError(null),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin'] }),
    onError: (e) => setError(errorMessage(e)),
  })
  return { run: (path: string, body?: unknown) => m.mutate({ path, body }), pending: m.isPending, error }
}
