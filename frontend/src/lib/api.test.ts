import { describe, expect, it, vi } from 'vitest'
import { ACCOUNT_LOCKED_EVENT, ApiError, apiFetch } from './api'

function mockFetch(status: number, body: unknown) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  )
}

describe('apiFetch', () => {
  it('throws ApiError with the backend error code', async () => {
    mockFetch(409, { error: { code: 'BOOKING_OVERLAP', message: 'x' } })
    const err = await apiFetch('/bookings', { method: 'POST' }).catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.code).toBe('BOOKING_OVERLAP')
    expect(err.status).toBe(409)
    expect(err.message).toBe('x')
  })

  it('sends the stored token as a bearer header', async () => {
    localStorage.setItem('token', 't')
    const spy = mockFetch(200, { data: [] })
    await apiFetch('/bookings/mine')
    const [url, init] = spy.mock.calls[0]
    expect(url).toBe('/api/bookings/mine')
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer t')
  })

  it('omits the token when auth is false and returns data + meta', async () => {
    localStorage.setItem('token', 't')
    const spy = mockFetch(200, { data: [{ id: 1 }], meta: { page: 1, limit: 20, total: 1 } })
    const res = await apiFetch<{ id: number }[]>('/rooms/search', { auth: false })
    expect(new Headers(spy.mock.calls[0][1]?.headers).get('Authorization')).toBeNull()
    expect(res.data).toEqual([{ id: 1 }])
    expect(res.meta?.total).toBe(1)
  })

  it('maps a network failure to ApiError NETWORK', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'))
    const err = await apiFetch('/x').catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.code).toBe('NETWORK')
  })
})

describe('apiFetch with FormData', () => {
  it('sends a FormData body as-is so the browser sets the multipart boundary', async () => {
    const spy = mockFetch(201, { data: [] })
    const form = new FormData()
    form.append('files', new Blob(['x'], { type: 'image/png' }), 'a.png')
    await apiFetch('/rooms/1/images', { method: 'POST', body: form })
    const [, init] = spy.mock.calls[0]
    expect(init?.body).toBe(form)
    expect(new Headers(init?.headers).get('Content-Type')).toBeNull()
  })
})

describe('apiFetch on a locked account', () => {
  it('clears the stored token and announces the lock on 403 ACCOUNT_LOCKED', async () => {
    localStorage.setItem('token', 't')
    mockFetch(403, { error: { code: 'ACCOUNT_LOCKED', message: 'Tài khoản đã bị khóa: Spam' } })
    const heard = vi.fn()
    window.addEventListener(ACCOUNT_LOCKED_EVENT, heard)
    const err = await apiFetch('/bookings/mine').catch((e) => e)
    window.removeEventListener(ACCOUNT_LOCKED_EVENT, heard)
    expect(err.code).toBe('ACCOUNT_LOCKED')
    expect(localStorage.getItem('token')).toBeNull()
    expect(heard).toHaveBeenCalledTimes(1)
  })
})
