import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockApi, renderWithProviders } from '../../test/render'
import AdminOverviewPage from './AdminOverviewPage'

const days = Array.from({ length: 30 }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, '0')}`, count: i === 29 ? 4 : 0 }))
const stats = {
  users: { guests: 20, hosts: 9, locked: 2 },
  publishedHomestays: 14,
  bookingsThisMonth: 37,
  revenueThisMonth: 12_500_000,
  bookingsByDay: days,
  pendingApprovals: 3,
}

describe('AdminOverviewPage', () => {
  it('shows the four headline tiles, 30 day bars and a link to pending approvals', async () => {
    mockApi({ 'GET /api/admin/stats': stats })
    renderWithProviders(<AdminOverviewPage />)
    const users = (await screen.findByText('Người dùng')).closest('section')!
    expect(within(users).getByText('29')).toBeInTheDocument()
    expect(within(users).getByText(/20 khách · 9 chủ nhà · 2 bị khóa/)).toBeInTheDocument()
    expect(within(screen.getByText('Homestay đang đăng').closest('section')!).getByText('14')).toBeInTheDocument()
    expect(within(screen.getByText('Đơn tháng này').closest('section')!).getByText('37')).toBeInTheDocument()
    expect(within(screen.getByText('Doanh thu tháng này').closest('section')!).getByText(/12\.500\.000/)).toBeInTheDocument()
    const bars = screen.getAllByTestId('day-bar')
    expect(bars).toHaveLength(30)
    expect(bars[29]).toHaveAttribute('title', '30/11: 4 đơn')
    expect(screen.getByRole('link', { name: /3 yêu cầu chờ duyệt/ })).toHaveAttribute('href', '/admin/approvals')
  })
})
