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
  requester: { id: 11, name: 'Hồ Văn Hà', phone: '0900000001' },
  homestay: { id: 3, name: 'Mây Homestay' },
  booking: { id: 31, code: 'HS7K2P9Q', checkIn: '2026-12-05', checkOut: '2026-12-07', numGuests: 2, totalPrice: 1400000, status: 'confirmed', room: { id: 9, name: 'Phòng Đồi' } },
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
    expect(row).toHaveTextContent('05/12/2026 → 07/12/2026 · 2 khách · 1.400.000đ')
    expect(within(row).getByRole('link', { name: '0900000001' })).toHaveAttribute('href', 'tel:0900000001')
    expect(within(row).getByRole('link', { name: 'HS7K2P9Q' })).toHaveAttribute('href', '/host/bookings?code=HS7K2P9Q')

    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await userEvent.click(within(row).getByRole('button', { name: 'Đồng ý hủy' }))
    await waitFor(() => expect(screen.queryByText('HS7K2P9Q')).not.toBeInTheDocument())
    expect(posted).toEqual(['/api/approvals/5/approve'])
  })

  it('a date change shows the old and the new dates and price', async () => {
    const change = {
      ...lateCancel,
      type: 'date_change',
      payload: { bookingId: 31, checkIn: '2026-12-10', checkOut: '2026-12-13', numGuests: 3, totalPrice: 2100000 },
      booking: { ...lateCancel.booking, numGuests: 2, totalPrice: 1400000 },
    }
    const posted: string[] = []
    mockApi({
      'GET /api/approvals': () => json(200, { data: [change], meta: { page: 1, limit: 50, total: 1 } }),
      'POST /api/approvals/': (path: string) => {
        posted.push(path)
        return json(200, { data: change })
      },
    })
    renderWithProviders(<ApprovalsPage />)
    const row = await screen.findByTestId('approval-row')
    expect(within(row).getByText('Đổi ngày')).toBeInTheDocument()
    expect(row).toHaveTextContent('05/12/2026 → 07/12/2026 · 2 khách · 1.400.000đ')
    expect(row).toHaveTextContent('10/12/2026 → 13/12/2026 · 3 khách · 2.100.000đ')
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await userEvent.click(within(row).getByRole('button', { name: 'Đồng ý đổi ngày' }))
    await waitFor(() => expect(posted).toEqual(['/api/approvals/5/approve']))
  })

  it('the admin sees the homestay before publishing it, and must say why when rejecting', async () => {
    const homestay = {
      id: 3,
      name: 'Mây Homestay',
      province: 'Sa Pa',
      district: null,
      address: '37 Cầu Mây',
      description: 'Nhà gỗ nhìn ra thung lũng',
      houseRules: 'Không hút thuốc',
      cancellationPolicy: 'strict',
      status: 'pending_review',
      rooms: [
        { id: 9, name: 'Phòng Đồi', capacity: 2, pricePerNight: 600000, coverImage: '/uploads/a.jpg' },
        { id: 10, name: 'Phòng Gió', capacity: 4, pricePerNight: 900000, coverImage: null },
      ],
    }
    const publish = { ...lateCancel, id: 6, type: 'homestay_publish', payload: { homestayId: 3 }, booking: null, homestay }
    const empty = { ...publish, id: 7, homestay: { ...homestay, id: 4, name: 'Nhà Trống', rooms: [] } }
    const sent: unknown[] = []
    localStorage.setItem('token', 'tok')
    mockApi({
      'GET /api/auth/me': { id: 1, name: 'Admin', email: 'a@x.vn', role: 'admin' },
      'GET /api/approvals': () => json(200, { data: [publish, empty], meta: { page: 1, limit: 50, total: 2 } }),
      'POST /api/approvals/6/reject': (_path: string, init?: RequestInit) => {
        sent.push(JSON.parse(String(init?.body)))
        return json(200, { data: publish })
      },
    })
    renderWithProviders(<ApprovalsPage />)
    const [row, emptyRow] = await screen.findAllByTestId('approval-row')
    expect(row).toHaveTextContent('37 Cầu Mây, Sa Pa')
    expect(row).toHaveTextContent('Nhà gỗ nhìn ra thung lũng')
    expect(within(row).getByRole('img', { name: 'Phòng Đồi' })).toHaveAttribute('src', '/uploads/a.jpg')
    expect(row).toHaveTextContent('Phòng Gió · 4 khách · 900.000đ')
    expect(row).toHaveTextContent('1 phòng chưa có ảnh')
    expect(within(row).getByRole('link', { name: 'Xem trang homestay' })).toHaveAttribute('href', '/homestays/3')
    expect(emptyRow).toHaveTextContent('Chưa có phòng nào')

    await userEvent.click(await within(row).findByRole('button', { name: 'Từ chối' }))
    const dialog = screen.getByRole('dialog', { name: 'Từ chối đăng homestay' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Thiếu ảnh phòng' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Từ chối' }))
    await waitFor(() => expect(sent).toEqual([{ reason: 'Thiếu ảnh phòng' }]))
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
