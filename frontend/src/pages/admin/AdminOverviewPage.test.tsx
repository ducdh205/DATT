import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { addDays, todayVn } from '../../lib/format'
import { json, mockApi, renderWithProviders } from '../../test/render'
import AdminOverviewPage from './AdminOverviewPage'

const days = Array.from({ length: 30 }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, '0')}`, count: i === 29 ? 4 : 0 }))
const stats = {
  users: { guests: 20, hosts: 9, admins: 1, locked: 2 },
  publishedHomestays: 14,
  bookingsThisMonth: 37,
  revenueThisMonth: { stayed: 12_500_000, upcoming: 51_000_000, unclosed: 2_000_000 },
  bookingsByDay: days,
  pendingApprovals: 3,
}

describe('AdminOverviewPage', () => {
  it('shows the to-do counts with links, the four headline tiles and 30 day bars', async () => {
    mockApi({
      'GET /api/admin/stats': stats,
      'GET /api/admin/bookings': (path: string) => json(200, { data: [], meta: { page: 1, limit: 1, total: path.includes('lockedHost') ? 0 : 5 } }),
      'GET /api/admin/reviews': () => json(200, { data: [], meta: { page: 1, limit: 1, total: 0 } }),
      'GET /api/admin/chat-logs': () => json(200, { data: [], meta: { page: 1, limit: 1, total: 2 } }),
    })
    renderWithProviders(<AdminOverviewPage />)
    const users = (await screen.findByText('Người dùng')).closest('section')!
    expect(within(users).getByText('30')).toBeInTheDocument()
    expect(within(users).getByText(/20 khách · 9 chủ nhà · 1 admin · 2 bị khóa/)).toBeInTheDocument()
    expect(within(screen.getByText('Homestay').closest('section')!).getByText('14')).toBeInTheDocument()
    expect(within(screen.getByText('Đơn mới tháng này').closest('section')!).getByText('37')).toBeInTheDocument()
    expect(screen.getByText('Hôm nay 4 · 7 ngày qua 4')).toBeInTheDocument()
    expect(screen.queryByText('đơn của chủ nhà bị khóa')).toBeNull()
    expect(within(screen.getByText('Doanh thu tháng này').closest('section')!).getByText(/12\.500\.000/)).toBeInTheDocument()
    const monthStart = `${todayVn().slice(0, 7)}-01`
    const hrefOf = (name: RegExp) => screen.getByRole('link', { name }).getAttribute('href')
    expect(hrefOf(/Đơn mới tháng này/)).toContain(`/admin/bookings?dateBy=createdAt&from=${monthStart}&to=`)
    expect(hrefOf(/Doanh thu tháng này/)).toContain(`/admin/bookings?stage=stayed&from=${monthStart}&to=`)
    expect(hrefOf(/51\.000\.000đ từ đơn đã xác nhận/)).toContain(`status=confirmed&from=${todayVn()}&to=`)
    expect(hrefOf(/2\.000\.000đ từ đơn quá ngày/)).toBe(`/admin/bookings?status=confirmed&from=${monthStart}&to=${addDays(todayVn(), -1)}`)
    const bars = screen.getAllByTestId('day-bar')
    expect(bars).toHaveLength(30)
    expect(bars[29]).toHaveTextContent('4 đơn · 30/11')
    expect(screen.getByRole('link', { name: /3\s*yêu cầu chờ duyệt/ })).toHaveAttribute('href', '/admin/approvals')
    expect(await screen.findByRole('link', { name: /5\s*đơn chờ xác nhận/ })).toHaveAttribute('href', '/admin/bookings?status=pending')
    expect(await screen.findByRole('link', { name: /2\s*câu trả lời bị 👎/ })).toHaveAttribute('href', '/admin/chat-logs?feedback=-1')
  })
})
