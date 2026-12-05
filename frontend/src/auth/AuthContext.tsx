import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ACCOUNT_LOCKED_EVENT, apiFetch, getToken, setToken } from '../lib/api'
import type { Role, User } from '../lib/types'

export type RegisterInput = { name: string; email: string; password: string; phone?: string; role: Extract<Role, 'guest' | 'host'> }

type AuthState = {
  user: User | null
  ready: boolean // false while a stored token is being checked
  login(email: string, password: string): Promise<User>
  register(input: RegisterInput): Promise<User>
  logout(): void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [token, setTokenState] = useState<string | null>(() => getToken())
  const [user, setUser] = useState<User | null>(null)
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
    apiFetch<User>('/auth/me')
      .then(({ data }) => !cancelled && setUser(data))
      .catch(() => !cancelled && apply(null)) // expired or revoked token
      .finally(() => !cancelled && setReady(true))
    return () => {
      cancelled = true
    }
  }, [token, user, apply])

  // A locked account is logged out on its first rejected request.
  useEffect(() => {
    const onLocked = () => apply(null)
    window.addEventListener(ACCOUNT_LOCKED_EVENT, onLocked)
    return () => window.removeEventListener(ACCOUNT_LOCKED_EVENT, onLocked)
  }, [apply])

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

  const value = useMemo(() => ({ user, ready, login, register, logout }), [user, ready, login, register, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
