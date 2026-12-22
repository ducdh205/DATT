import { act, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { getToken } from '../lib/api'
import { json, mockApi, renderWithProviders } from '../test/render'
import { useAuth } from './AuthContext'

const USERS: Record<string, object> = {
  'token-a': { id: 1, name: 'Khách An', email: 'a@x.vn', role: 'guest' },
  'token-b': { id: 2, name: 'Khách Bình', email: 'b@x.vn', role: 'guest' },
}

function WhoAmI() {
  const { user, ready } = useAuth()
  if (!ready) return <p>đang kiểm tra</p>
  return <p>{user ? user.name : 'chưa đăng nhập'}</p>
}

/** /auth/me trả về người ứng với token được gửi lên. */
function mockMe() {
  return mockApi({
    'GET /api/auth/me': (_path: string, init?: RequestInit) => {
      const token = new Headers(init?.headers).get('Authorization')?.replace('Bearer ', '') ?? ''
      return json(200, { data: USERS[token] })
    },
  })
}

/** Tab khác ghi token mới: trình duyệt đổi localStorage chung rồi báo cho tab này bằng sự kiện storage. */
function otherTabWrites(token: string | null) {
  if (token) localStorage.setItem('token', token)
  else localStorage.removeItem('token')
  act(() => void window.dispatchEvent(new StorageEvent('storage', { key: 'token', newValue: token })))
}

describe('AuthProvider with several tabs', () => {
  it('another tab logs in with another account → this tab switches to that account too', async () => {
    localStorage.setItem('token', 'token-a')
    mockMe()
    renderWithProviders(<WhoAmI />)
    expect(await screen.findByText('Khách An')).toBeInTheDocument()
    otherTabWrites('token-b')
    expect(screen.queryByText('Khách An')).not.toBeInTheDocument()
    expect(await screen.findByText('Khách Bình')).toBeInTheDocument()
  })

  it('another tab logs out → this tab logs out', async () => {
    localStorage.setItem('token', 'token-a')
    mockMe()
    renderWithProviders(<WhoAmI />)
    expect(await screen.findByText('Khách An')).toBeInTheDocument()
    otherTabWrites(null)
    expect(await screen.findByText('chưa đăng nhập')).toBeInTheDocument()
  })

  it('an expired token is dropped, but a server error does not log every tab out', async () => {
    localStorage.setItem('token', 'token-a')
    mockApi({ 'GET /api/auth/me': () => json(500, { error: { code: 'INTERNAL', message: 'x' } }) })
    const { unmount } = renderWithProviders(<WhoAmI />)
    expect(await screen.findByText('chưa đăng nhập')).toBeInTheDocument()
    expect(getToken()).toBe('token-a')
    unmount()

    mockApi({ 'GET /api/auth/me': () => json(401, { error: { code: 'UNAUTHORIZED', message: 'x' } }) })
    renderWithProviders(<WhoAmI />)
    expect(await screen.findByText('chưa đăng nhập')).toBeInTheDocument()
    expect(getToken()).toBeNull()
  })
})
