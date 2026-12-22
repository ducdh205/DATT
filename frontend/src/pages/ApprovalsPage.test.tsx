import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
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
    await userEvent.click(within(row).getByRole('button', { name: 'Duyệt' }))
    await waitFor(() => expect(screen.queryByText('HS7K2P9Q')).not.toBeInTheDocument())
    expect(posted).toEqual(['/api/approvals/5/approve'])
  })
})
