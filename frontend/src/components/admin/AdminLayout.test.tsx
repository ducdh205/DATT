import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockApi, renderWithProviders } from '../../test/render'
import AdminLayout from './AdminLayout'

const stats = {
  users: { guests: 1, hosts: 1, admins: 1, locked: 0 },
  publishedHomestays: 1,
  bookingsThisMonth: 0,
  revenueThisMonth: { stayed: 0, upcoming: 0, unclosed: 0 },
  bookingsByDay: [],
  pendingApprovals: 3,
}

describe('AdminLayout', () => {
  it('shows the eight admin sections in order with the pending-approvals badge', async () => {
    mockApi({ 'GET /api/admin/stats': stats })
    renderWithProviders(<AdminLayout />, '/admin')
    const nav = screen.getByRole('navigation', { name: 'Quản trị' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/admin',
      '/admin/users',
      '/admin/homestays',
      '/admin/bookings',
      '/admin/reviews',
      '/admin/approvals',
      '/admin/chat-logs',
      '/admin/knowledge',
    ])
    expect(links[0]).toHaveTextContent('Tổng quan')
    expect(await within(links[5]).findByText('3')).toBeInTheDocument()
  })

  it('hides the badge when nothing is pending', async () => {
    mockApi({ 'GET /api/admin/stats': { ...stats, pendingApprovals: 0 } })
    renderWithProviders(<AdminLayout />, '/admin')
    const duyet = screen.getByRole('link', { name: /Duyệt/ })
    await screen.findByRole('link', { name: /Duyệt/ })
    expect(duyet).toHaveTextContent(/^Duyệt$/)
  })
})
