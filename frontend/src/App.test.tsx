import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AppRoutes } from './App'
import { json, mockApi, renderWithProviders } from './test/render'

const guest = { id: 11, name: 'Hồ Văn Hà', email: 'khach@gmail.com', role: 'guest' }

describe('login flow', () => {
  it('shows the user name in the header after logging in', async () => {
    mockApi({ 'POST /api/auth/login': () => json(200, { data: { user: guest, token: 'tok' } }) })
    renderWithProviders(<AppRoutes />, '/login')
    await userEvent.type(screen.getByLabelText('Tên đăng nhập'), 'khach@gmail.com')
    await userEvent.type(screen.getByLabelText('Mật khẩu'), 'Demo@123456')
    await userEvent.click(within(screen.getByRole('form', { name: 'Đăng nhập' })).getByRole('button', { name: 'Đăng nhập' }))
    expect(await screen.findByTestId('current-user')).toHaveTextContent('Hồ Văn Hà')
    expect(localStorage.getItem('token')).toBe('tok')
  })

  it('shows the backend error on wrong password', async () => {
    mockApi({ 'POST /api/auth/login': () => json(401, { error: { code: 'INVALID_CREDENTIALS', message: 'Email hoặc mật khẩu không đúng' } }) })
    renderWithProviders(<AppRoutes />, '/login')
    await userEvent.type(screen.getByLabelText('Tên đăng nhập'), 'a@b.vn')
    await userEvent.type(screen.getByLabelText('Mật khẩu'), 'x')
    await userEvent.click(within(screen.getByRole('form', { name: 'Đăng nhập' })).getByRole('button', { name: 'Đăng nhập' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Email hoặc mật khẩu không đúng')
  })

  it('guards host pages', async () => {
    localStorage.setItem('token', 'tok')
    mockApi({ 'GET /api/auth/me': guest })
    renderWithProviders(<AppRoutes />, '/host/rooms')
    expect(await screen.findByText('Bạn không có quyền xem trang này.')).toBeInTheDocument()
  })
})
