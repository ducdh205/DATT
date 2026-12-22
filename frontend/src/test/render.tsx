import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { vi } from 'vitest'
import { AuthProvider } from '../auth/AuthContext'

/** Render inside the app's providers at `path`. */
export function renderWithProviders(ui: ReactElement, path = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const router = createMemoryRouter([{ path: '*', element: ui }], { initialEntries: [path] })
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  )
}

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

type Handler = (url: string, init: RequestInit | undefined) => Response | Promise<Response> | undefined

/** fetch mock routed by "METHOD /path" prefix; unmatched calls fail the test loudly. */
export function mockApi(routes: Record<string, Handler | unknown>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const method = (init?.method ?? 'GET').toUpperCase()
    const path = url.replace(/^https?:\/\/[^/]+/, '')
    const key = Object.keys(routes)
      .filter((k) => {
        const [m, p] = k.split(' ')
        return m === method && path.startsWith(p)
      })
      .sort((a, b) => b.length - a.length)[0]
    if (!key) throw new Error(`unmocked fetch ${method} ${path}`)
    const r = routes[key]
    if (typeof r === 'function') {
      const res = await (r as Handler)(path, init)
      if (res) return res
    }
    return json(200, { data: r })
  })
}
