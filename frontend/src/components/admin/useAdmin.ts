import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { apiFetch, errorMessage } from '../../lib/api'
import { queryKeys } from '../../lib/queryKeys'

const ADMIN_PAGE_SIZE = 20

/** Số dòng của một danh sách admin khi lọc bằng `query` (chỉ xin một dòng rồi đọc meta.total). */
export function useAdminCount(resource: string, query: string) {
  const count = useQuery({
    queryKey: queryKeys.adminCount(resource, query),
    queryFn: () => apiFetch<unknown[]>(`/admin/${resource}?limit=1&${query}`),
  })
  return count.data?.meta?.total
}

/**
 * One paginated admin list. The page and the filters live in the URL, so reload, Back and shared links keep them.
 * `filterKeys` are the query params `path` accepts. The previous page stays on screen while the next one loads.
 */
export function useAdminList<T>(path: string, filterKeys: string[]) {
  const [params, setParams] = useSearchParams()
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1)
  const filters: Record<string, string> = Object.fromEntries(filterKeys.map((k) => [k, params.get(k) ?? '']))

  const request = new URLSearchParams({ page: String(page), limit: String(ADMIN_PAGE_SIZE) })
  for (const [key, value] of Object.entries(filters)) if (value) request.set(key, value)
  const query = useQuery({
    queryKey: queryKeys.adminList(path, request.toString()),
    queryFn: () => apiFetch<T[]>(`${path}?${request}`),
    placeholderData: keepPreviousData,
  })

  /** Changes some filters ('' removes one) and goes back to page 1. */
  const setFilters = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params)
    next.delete('page')
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true })
  }
  const setPage = (p: number) => {
    const next = new URLSearchParams(params)
    next.set('page', String(p))
    setParams(next)
    document.documentElement.scrollTop = 0
  }
  const clear = () => setFilters(Object.fromEntries(filterKeys.map((k) => [k, ''])))
  const filtered = Object.values(filters).some(Boolean)

  return { query, page, setPage, filters, setFilters, clear, filtered }
}

export type AdminList<T> = ReturnType<typeof useAdminList<T>>

export type Notice = { tone: 'success' | 'error'; text: string }

/**
 * POST an admin action (lock, hide, cancel…) and refresh every admin query (lists and the stats badge).
 * `notice` is what to show in a Toast: `done` when it worked, the backend's message when it did not.
 */
export function useAdminAction() {
  const qc = useQueryClient()
  const [notice, setNotice] = useState<Notice | null>(null)
  const m = useMutation({
    mutationFn: ({ path, body }: { path: string; done: string; body?: unknown }) => apiFetch(path, { method: 'POST', json: body ?? {} }),
    onMutate: () => setNotice(null),
    onSuccess: (_, { done }) => {
      setNotice({ tone: 'success', text: done })
      qc.invalidateQueries({ queryKey: queryKeys.allAdmin })
    },
    onError: (e) => setNotice({ tone: 'error', text: errorMessage(e) }),
  })
  return {
    run: (path: string, done: string, body?: unknown) => m.mutate({ path, done, body }),
    pending: m.isPending,
    notice,
    dismiss: () => setNotice(null),
  }
}
