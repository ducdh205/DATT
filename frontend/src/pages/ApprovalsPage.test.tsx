import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AdminLayout from '../components/admin/AdminLayout'
import { json, mockApi, renderWithProviders } from '../test/render'
import ApprovalsPage from './ApprovalsPage'

const lateCancel = {
  id: 5,
  type: 'late_cancellation',
  status: 'pending',
  payload: { bookingId: 31, reason: 'bận việc đột xuất' },
  requestedBy: 11,
  homestayId: 3,
  threadId: null,
  createdAt: '2026-12-01T03:00:00.000Z',
  requester: { id: 11, name: 'Hồ Văn Hà' },
  homestay: { id: 3, name: 'Mây Homestay' },
  booking: { id: 31, code: 'HS7K2P9Q', checkIn: '2026-12-05', checkOut: '2026-12-07', status: 'confirmed', room: { id: 9, name: 'Phòng Đồi' } },
}

afterEach(() => vi.restoreAllMocks())

describe('ApprovalsPage', () => {
  it('shows request details; approving calls the API and removes the row from the pending list', async () => {
    let decided = false
    const posted: string[] = []
    mockApi({
      'GET /api/approvals': (path: string) => {
        expect(path).toContain('status=pending')
        return json(200, { data: decided ? [] : [lateCancel], meta: { page: 1, limit: 50, total: decided ? 0 : 1 } })
      },
      'POST /api/approvals/': (path: string) => {
        posted.push(path)
        decided = true
        return json(200, { data: { ...lateCancel, status: 'approved' } })
      },
    })
    renderWithProviders(<ApprovalsPage />)

    const row = (await screen.findByText('HS7K2P9Q')).closest('[data-testid="approval-row"]') as HTMLElement
    expect(within(row).getByText('Hủy muộn')).toBeInTheDocument()
    expect(within(row).getByText(/Hồ Văn Hà/)).toBeInTheDocument()
    expect(within(row).getByText(/bận việc đột xuất/)).toBeInTheDocument()

    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await userEvent.click(within(row).getByRole('button', { name: 'Đồng ý hủy' }))
    await waitFor(() => expect(screen.queryByText('HS7K2P9Q')).not.toBeInTheDocument())
    expect(posted).toEqual(['/api/approvals/5/approve'])
  })

  it('a host cannot decide a homestay-publish request, an admin can', async () => {
    const publish = { ...lateCancel, id: 6, type: 'homestay_publish', payload: { homestayId: 3 }, booking: null }
    const as = (role: string) => {
      localStorage.setItem('token', 'tok')
      mockApi({
        'GET /api/auth/me': { id: 2, name: 'Sơn', email: 'h@x.vn', role },
        'GET /api/approvals': () => json(200, { data: [publish], meta: { page: 1, limit: 50, total: 1 } }),
      })
      return renderWithProviders(<ApprovalsPage />)
    }
    const { unmount } = as('host')
    expect(await screen.findByText('Chờ quản trị viên duyệt')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Duyệt' })).not.toBeInTheDocument()
    unmount()
    as('admin')
    expect(await screen.findByRole('button', { name: 'Duyệt' })).toBeInTheDocument()
  })

  it('approving inside the admin area refreshes the pending badge in the sidebar', async () => {
    let pending = 1
    mockApi({
      'GET /api/admin/stats': () => json(200, { data: { pendingApprovals: pending } }),
      'GET /api/approvals': () => json(200, { data: pending ? [lateCancel] : [], meta: { page: 1, limit: 50, total: pending } }),
      'POST /api/approvals/': () => {
        pending = 0
        return json(200, { data: { ...lateCancel, status: 'approved' } })
      },
    })
    renderWithProviders(
      <Routes>
        <Route element={<AdminLayout />}>
          <Route path="/admin/approvals" element={<ApprovalsPage />} />
        </Route>
      </Routes>,
      '/admin/approvals',
    )
    const link = within(screen.getByRole('navigation', { name: 'Quản trị' })).getByRole('link', { name: /Duyệt/ })
    await waitFor(() => expect(link).toHaveTextContent('Duyệt1'))

    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await userEvent.click(await screen.findByRole('button', { name: 'Đồng ý hủy' }))
    await waitFor(() => expect(link).toHaveTextContent(/^Duyệt$/))
  })
})
