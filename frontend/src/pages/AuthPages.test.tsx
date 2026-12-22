import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { json, mockApi, renderWithProviders } from '../test/render'
import LoginPage from './LoginPage'
import RegisterPage from './RegisterPage'

const user = (role: string) => ({ id: 11, name: 'Hà', email: 'ha@x.vn', role })

const open = (path: string) =>
  renderWithProviders(
    <Routes>
      <Route path="/" element={<p>Trang chủ</p>} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/bookings" element={<p>Trang đơn</p>} />
      <Route path="/host" element={<p>Trang chủ nhà</p>} />
    </Routes>,
    path,
  )

const send = (form: string) => userEvent.click(within(screen.getByRole('form', { name: form })).getByRole('button', { name: form }))

describe('login', () => {
  it('sends a visitor who is already logged in away from the form', async () => {
    localStorage.setItem('token', 'tok')
    mockApi({ 'GET /api/auth/me': user('guest') })
    open('/login')
    expect(await screen.findByText('Trang chủ')).toBeInTheDocument()
  })

  it('names the missing fields without calling the server', async () => {
    const api = mockApi({})
    open('/login')
    await send('Đăng nhập')
    expect(screen.getByText(/Nhập email bạn đã đăng ký/)).toBeInTheDocument()
    expect(screen.getByLabelText('Mật khẩu')).toHaveAccessibleDescription('Nhập mật khẩu')
    expect(api).not.toHaveBeenCalled()
  })

  it.each([
    ['guest', 'Trang đơn'],
    ['host', 'Trang chủ nhà'], // a host cannot open /bookings
  ])('takes a %s with next=/bookings to "%s"', async (role, landing) => {
    mockApi({ 'POST /api/auth/login': () => json(200, { data: { user: user(role), token: 'tok' } }) })
    open('/login?next=%2Fbookings')
    expect(screen.getByRole('link', { name: 'Đăng ký' })).toHaveAttribute('href', '/register?next=%2Fbookings')
    await userEvent.type(screen.getByLabelText('Tên đăng nhập'), 'ha@x.vn')
    await userEvent.type(screen.getByLabelText('Mật khẩu'), 'secret')
    await send('Đăng nhập')
    expect(await screen.findByText(landing)).toBeInTheDocument()
  })

  it('shows and hides the password', async () => {
    open('/login')
    const password = screen.getByLabelText('Mật khẩu')
    await userEvent.click(screen.getByRole('button', { name: 'Hiện mật khẩu' }))
    expect(password).toHaveAttribute('type', 'text')
    await userEvent.click(screen.getByRole('button', { name: 'Ẩn mật khẩu' }))
    expect(password).toHaveAttribute('type', 'password')
  })
})

describe('register', () => {
  it('explains each wrong field, then a taken email', async () => {
    const api = mockApi({ 'POST /api/auth/register': () => json(409, { error: { code: 'EMAIL_TAKEN', message: 'Email đã được sử dụng' } }) })
    open('/register')
    await userEvent.type(screen.getByLabelText('Email'), 'abc@x')
    await userEvent.type(screen.getByLabelText('Mật khẩu'), '123')
    await send('Đăng ký')
    expect(screen.getByText('Nhập họ tên của bạn')).toBeInTheDocument()
    expect(screen.getByText(/Email chưa đúng/)).toBeInTheDocument()
    expect(screen.getByText('Mật khẩu cần ít nhất 8 ký tự')).toBeInTheDocument()
    expect(api).not.toHaveBeenCalled()

    await userEvent.type(screen.getByLabelText('Họ tên'), 'Hà')
    await userEvent.type(screen.getByLabelText('Email'), '.vn')
    await userEvent.type(screen.getByLabelText('Mật khẩu'), '45678')
    await userEvent.type(screen.getByLabelText('Số điện thoại'), '0912345678')
    await send('Đăng ký')
    expect(await screen.findByText(/Email này đã có tài khoản/)).toBeInTheDocument()
  })

  it('creates a host account from the role choice', async () => {
    const sent: unknown[] = []
    mockApi({
      'POST /api/auth/register': (_path: string, init?: RequestInit) => {
        sent.push(JSON.parse(String(init?.body)))
        return json(201, { data: { user: user('host'), token: 'tok' } })
      },
    })
    open('/register')
    await userEvent.click(screen.getByRole('radio', { name: 'Chủ homestay' }))
    await userEvent.type(screen.getByLabelText('Họ tên'), 'Hà')
    await userEvent.type(screen.getByLabelText('Email'), 'ha@x.vn')
    await userEvent.type(screen.getByLabelText('Mật khẩu'), '12345678')
    await userEvent.type(screen.getByLabelText('Số điện thoại'), '0912345678')
    await send('Đăng ký')
    expect(await screen.findByText('Trang chủ nhà')).toBeInTheDocument()
    expect(sent).toEqual([{ name: 'Hà', email: 'ha@x.vn', password: '12345678', phone: '0912345678', role: 'host' }])
  })
})
