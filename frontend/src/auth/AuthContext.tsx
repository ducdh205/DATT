import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { SESSION_ENDED_EVENT, apiFetch, getToken, setToken } from '../lib/api'
import type { Role, User } from '../lib/types'

export type RegisterInput = { name: string; email: string; password: string; phone: string; role: Extract<Role, 'guest' | 'host'> }

/** Máy chủ lỗi lúc mở trang thì hỏi lại sau chừng này, để người dùng không phải tự tải lại trang. */
const RETRY_MS = 5000

type AuthState = {
  user: User | null
  ready: boolean // false while a stored token is being checked
  login(email: string, password: string): Promise<User>
  register(input: RegisterInput): Promise<User>
  logout(): void
  /** Người dùng vừa sửa tên hoặc số điện thoại của mình. */
  updateUser(user: User): void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [token, setTokenState] = useState<string | null>(() => getToken())
  const [user, setUser] = useState<User | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [ready, setReady] = useState(() => getToken() === null)

  const apply = useCallback(
    (next: { user: User; token: string } | null) => {
      setToken(next?.token ?? null)
      setTokenState(next?.token ?? null)
      setUser(next?.user ?? null)
      queryClient.clear() // never show one account's cached data to the next
    },
    [queryClient],
  )

  useEffect(() => {
    if (!token || user) return
    let cancelled = false
    let retry: ReturnType<typeof setTimeout> | undefined
    apiFetch<User>('/auth/me')
      .then(({ data }) => !cancelled && setUser(data))
      .catch(() => {
        // Token bị từ chối thì SESSION_ENDED_EVENT đã xóa nó. Còn token nghĩa là mạng hoặc máy chủ lỗi: thử lại sau.
        if (!cancelled && getToken()) retry = setTimeout(() => setAttempt((count) => count + 1), RETRY_MS)
      })
      .finally(() => !cancelled && setReady(true))
    return () => {
      cancelled = true
      clearTimeout(retry)
    }
  }, [token, user, attempt])

  // A locked account or an expired token is logged out on its first rejected request.
  useEffect(() => {
    const onEnded = () => apply(null)
    window.addEventListener(SESSION_ENDED_EVENT, onEnded)
    return () => window.removeEventListener(SESSION_ENDED_EVENT, onEnded)
  }, [apply])

  // Các tab dùng chung một token. Tab khác đổi tài khoản hay đăng xuất thì tab này phải đổi theo, nếu không nó vẫn
  // hiện tên người cũ trong khi đơn đặt phòng lại được gửi bằng token của người mới.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== 'token' && event.key !== null) return // key null: tab khác xóa sạch localStorage
      const newToken = getToken()
      setTokenState(newToken)
      setUser(null)
      setReady(newToken === null)
      queryClient.clear()
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [queryClient])

  /** Login and register both answer `{ user, token }`; store it and mark the session ready. */
  const authenticate = useCallback(
    async (path: '/auth/login' | '/auth/register', body: unknown) => {
      const { data } = await apiFetch<{ user: User; token: string }>(path, { method: 'POST', json: body, auth: false })
      apply(data)
      setReady(true)
      return data.user
    },
    [apply],
  )

  const login = useCallback((email: string, password: string) => authenticate('/auth/login', { email, password }), [authenticate])
  const register = useCallback((input: RegisterInput) => authenticate('/auth/register', input), [authenticate])
  const logout = useCallback(() => apply(null), [apply])

  const value = useMemo(() => ({ user, ready, login, register, logout, updateUser: setUser }), [user, ready, login, register, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
