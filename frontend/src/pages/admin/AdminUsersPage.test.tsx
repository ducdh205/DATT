import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { json, mockApi, renderWithProviders } from '../../test/render'
import AdminUsersPage from './AdminUsersPage'

const me = { id: 1, name: 'Quản trị', email: 'admin@gmail.com', role: 'admin', status: 'active', lockedReason: null, lockedAt: null, createdAt: '2026-12-01T00:00:00.000Z' }
const an = { id: 2, name: 'Nguyễn An', email: 'an@x.vn', role: 'guest', status: 'active', lockedReason: null, lockedAt: null, createdAt: '2026-12-02T00:00:00.000Z' }
const binh = { id: 3, name: 'Trần Bình', email: 'binh@x.vn', role: 'host', status: 'locked', lockedReason: 'Lừa đảo', lockedAt: '2026-12-03T00:00:00.000Z', createdAt: '2026-12-02T00:00:00.000Z' }

let paths: string[]
let posts: { path: string; body: unknown }[]

beforeEach(() => {
  localStorage.setItem('token', 'tok')
  paths = []
  posts = []
  mockApi({
    'GET /api/admin/bookings': (path: string) => json(200, { data: [], meta: { page: 1, limit: 1, total: path.includes('stage=upcoming&q=an%40x.vn') ? 2 : 0 } }),
    'GET /api/auth/me': me,
    'GET /api/admin/users': (path: string) => {
      paths.push(path)
      return json(200, { data: [me, an, binh], meta: { page: 1, limit: 20, total: 3 } })
    },
    'POST /api/admin/users': (path: string, init: RequestInit | undefined) => {
      posts.push({ path, body: init?.body ? JSON.parse(String(init.body)) : undefined })
      return json(200, { data: an })
    },
  })
})

const row = (name: string) => screen.getByText(name).closest('tr')!

describe('AdminUsersPage', () => {
  it('puts search, role and status into the request', async () => {
    renderWithProviders(<AdminUsersPage />)
    await screen.findByText('Nguyễn An')
    await userEvent.type(screen.getByPlaceholderText('Tên, email hoặc SĐT'), 'an')
    await userEvent.selectOptions(screen.getByLabelText('Vai trò'), 'host')
    await userEvent.selectOptions(screen.getByLabelText('Trạng thái'), 'locked')
    await waitFor(() => {
      const last = paths[paths.length - 1]
      expect(last).toContain('q=an')
      expect(last).toContain('role=host')
      expect(last).toContain('status=locked')
    })
  })

  it('starts from the filters in the URL and "Xóa lọc" removes them', async () => {
    renderWithProviders(<AdminUsersPage />, '/admin/users?q=an&role=guest&page=2')
    await screen.findByText('Nguyễn An')
    expect(paths[0]).toMatch(/page=2.*q=an&role=guest/)
    expect(screen.getByLabelText('Tìm người dùng')).toHaveValue('an')
    await userEvent.click(screen.getByRole('button', { name: 'Xóa lọc' }))
    await waitFor(() => expect(paths[paths.length - 1]).toMatch(/page=1&limit=20$/))
    expect(screen.getByLabelText('Tìm người dùng')).toHaveValue('')
  })

  it('locks with a typed reason and refetches; closing the dialog sends nothing', async () => {
    renderWithProviders(<AdminUsersPage />)
    await screen.findByText('Nguyễn An')
    await userEvent.click(within(row('Nguyễn An')).getByRole('button', { name: 'Khóa' }))
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Khóa tài khoản' })).toBeDisabled()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(posts).toEqual([])
    const before = paths.length
    await userEvent.click(within(row('Nguyễn An')).getByRole('button', { name: 'Khóa' }))
    expect(await screen.findByText('Còn 2 đơn sắp tới.')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Lý do'), ' Spam ')
    await userEvent.click(screen.getByRole('button', { name: 'Khóa tài khoản' }))
    await waitFor(() => expect(posts).toEqual([{ path: '/api/admin/users/2/lock', body: { reason: 'Spam' } }]))
    await waitFor(() => expect(paths.length).toBeGreaterThan(before))
    expect(await screen.findByText('Đã khóa Nguyễn An')).toBeInTheDocument()
  })

  it('a locked row shows the badge with its reason and an unlock button; the admin row has no lock button', async () => {
    renderWithProviders(<AdminUsersPage />)
    await screen.findByText('Trần Bình')
    expect(within(row('Trần Bình')).getByText('Đã khóa')).toBeInTheDocument()
    expect(within(row('Trần Bình')).getByText('Lừa đảo')).toBeInTheDocument()
    await userEvent.click(within(row('Trần Bình')).getByRole('button', { name: 'Mở khóa' }))
    await waitFor(() => expect(posts[0].path).toBe('/api/admin/users/3/unlock'))
    expect(within(row('Quản trị')).queryByRole('button', { name: 'Khóa' })).toBeNull()
  })

  it('someone who forgot the password: the admin gives a temporary one, shown once', async () => {
    const hoa = { ...an, id: 4, name: 'Lê Hoa', phone: '0900000004', resetRequestedAt: '2026-12-21T00:00:00.000Z' }
    mockApi({
      'GET /api/auth/me': me,
      'GET /api/admin/users': () => json(200, { data: [an, hoa], meta: { page: 1, limit: 20, total: 2 } }),
      'POST /api/admin/users/4/reset-password': { temporaryPassword: 'Ab3dE5gH7k' },
    })
    renderWithProviders(<AdminUsersPage />)
    await screen.findByText('Lê Hoa')
    expect(within(row('Nguyễn An')).queryByRole('button', { name: 'Cấp mật khẩu' })).toBeNull()
    await userEvent.click(within(row('Lê Hoa')).getByRole('button', { name: 'Cấp mật khẩu' }))
    expect(within(screen.getByRole('dialog')).getByText('0900000004')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cấp mật khẩu tạm' }))
    expect(await screen.findByText('Ab3dE5gH7k')).toBeInTheDocument()
  })
})
