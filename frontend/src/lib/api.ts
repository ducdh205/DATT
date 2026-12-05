import { readStorage, writeStorage } from './storage'
import type { Meta } from './types'

export const API_URL: string = import.meta.env.VITE_API_URL ?? '/api'
export const AI_URL: string = import.meta.env.VITE_AI_URL ?? '/ai'

export class ApiError extends Error {
  status: number
  code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export function getToken(): string | null {
  return readStorage('token')
}

export function setToken(token: string | null): void {
  writeStorage('token', token)
}

/** Adds `Authorization: Bearer <token>` when someone is logged in. Used for both the backend and the AI service. */
export function addAuthHeader(h: Headers): Headers {
  const token = getToken()
  if (token) h.set('Authorization', `Bearer ${token}`)
  return h
}

/** Fired on window when the backend says the account is locked; AuthProvider logs out. */
export const ACCOUNT_LOCKED_EVENT = 'hst:account-locked'

export type ApiInit = RequestInit & { auth?: boolean; json?: unknown }

/** Backend call: `{ data, meta? }` on 2xx, otherwise throws ApiError carrying the backend's error code. */
export async function apiFetch<T>(path: string, init: ApiInit = {}): Promise<{ data: T; meta?: Meta }> {
  const { auth = true, json, headers, ...rest } = init
  const h = new Headers(headers)
  if (json !== undefined) {
    h.set('Content-Type', 'application/json')
    rest.body = JSON.stringify(json)
  }
  if (auth) addAuthHeader(h)

  let res: Response
  try {
    res = await fetch(API_URL + path, { ...rest, headers: h })
  } catch {
    throw new ApiError(0, 'NETWORK', 'Không kết nối được máy chủ, bạn thử lại sau nhé.')
  }
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    if (body?.error?.code === 'ACCOUNT_LOCKED') {
      setToken(null)
      window.dispatchEvent(new Event(ACCOUNT_LOCKED_EVENT))
    }
    throw new ApiError(res.status, body?.error?.code ?? `HTTP_${res.status}`, body?.error?.message ?? res.statusText)
  }
  return { data: body?.data as T, meta: body?.meta }
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message
  return 'Đã có lỗi xảy ra.'
}
