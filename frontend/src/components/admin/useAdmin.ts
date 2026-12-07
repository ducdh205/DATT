import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { apiFetch, errorMessage } from '../../lib/api'

const ADMIN_PAGE_SIZE = 20

/**
 * One paginated admin list: the current page and the query for `/admin/<resource>?page&limit&<filters>`
 * (empty filters are left out). The previous page stays on screen while the next one loads.
 * `filter(setX)` wraps a filter's setter so changing it goes back to page 1.
 */
export function useAdminList<T>(resource: string, filters: Record<string, string>) {
  const [page, setPage] = useState(1)
  const params = new URLSearchParams({ page: String(page), limit: String(ADMIN_PAGE_SIZE) })
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value)
  const list = useQuery({
    queryKey: ['admin', resource, params.toString()],
    queryFn: () => apiFetch<T[]>(`/admin/${resource}?${params}`),
    placeholderData: keepPreviousData,
  })
  const filter =
    <V,>(set: (v: V) => void) =>
    (v: V) => {
      set(v)
      setPage(1)
    }
  return { list, page, setPage, filter }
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
