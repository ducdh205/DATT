import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AppRoutes } from '../App'
import { json, mockApi, renderWithProviders } from '../test/render'

const me = { id: 11, name: 'Hà', email: 'g@x.vn', role: 'guest', phone: null }

function open(path: string, routes: Record<string, unknown>) {
  localStorage.setItem('token', 'tok')
  mockApi({ 'GET /api/auth/me': me, ...routes })
  renderWithProviders(<AppRoutes />, path)
}

describe('account page', () => {
  it('saves the name and phone, and the header shows the new name at once', async () => {
    open('/account', { 'PATCH /api/auth/me': (_path: string, init?: RequestInit) => json(200, { data: { ...me, ...JSON.parse(String(init?.body)) } }) })
    const name = await screen.findByLabelText('Họ tên')
    await userEvent.clear(name)
    await userEvent.type(name, 'Lan')
    expect(screen.getByRole('button', { name: 'Lưu thông tin' })).toBeDisabled() // chưa có số điện thoại
    await userEvent.type(screen.getByLabelText('Số điện thoại'), '0912345678')
    await userEvent.click(screen.getByRole('button', { name: 'Lưu thông tin' }))
    expect(await screen.findByText('Đã lưu thông tin')).toBeInTheDocument()
    expect(screen.getByTestId('current-user')).toHaveTextContent('Lan')
  })

  it('a wrong current password is explained and does not log the user out', async () => {
    open('/account', { 'POST /api/auth/change-password': () => json(400, { error: { code: 'WRONG_PASSWORD', message: 'Mật khẩu hiện tại không đúng' } }) })
    const form = within(await screen.findByRole('form', { name: 'Đổi mật khẩu' }))
    await userEvent.type(form.getByLabelText('Mật khẩu hiện tại'), 'sai')
    await userEvent.type(form.getByLabelText('Mật khẩu mới'), 'MatKhauMoi1')
    await userEvent.click(form.getByRole('button', { name: 'Đổi mật khẩu' }))
    expect(await screen.findByText('Mật khẩu hiện tại không đúng')).toBeInTheDocument()
    expect(localStorage.getItem('token')).toBe('tok')
  })

  it('forgotten password: sends the email and says what happens next', async () => {
    const sent: unknown[] = []
    mockApi({
      'POST /api/auth/forgot-password': (_path: string, init?: RequestInit) => {
        sent.push(JSON.parse(String(init?.body)))
        return json(200, { data: { received: true } })
      },
    })
    renderWithProviders(<AppRoutes />, '/login')
    await userEvent.click(screen.getByRole('link', { name: 'Quên mật khẩu?' }))
    await userEvent.type(screen.getByLabelText('Email đã đăng ký'), 'g@x.vn')
    await userEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }))
    expect(await screen.findByText(/Đã nhận yêu cầu/)).toBeInTheDocument()
    expect(sent).toEqual([{ email: 'g@x.vn' }])
  })
})
