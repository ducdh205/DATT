import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { json, mockApi, renderWithProviders } from '../../test/render'
import HostBookingsPage from './HostBookingsPage'

const base = {
  id: 31,
  code: 'HS7K2P9Q',
  roomId: 12,
  guestId: 11,
  numGuests: 2,
  totalPrice: 1400000,
  createdAt: '2026-12-01T00:00:00.000Z',
  room: { id: 12, name: 'Deluxe Đồi Thông', homestay: { id: 3, name: 'Mây Lang Thang', province: 'Đà Lạt' } },
  guest: { id: 11, name: 'Khách Hà', phone: '0900000001' },
}

function setup(bookings: object[], extra: Record<string, unknown> = {}) {
  localStorage.setItem('token', 'tok')
  return mockApi({
    'GET /api/auth/me': { id: 2, name: 'Sơn', email: 'h@x.vn', role: 'host' },
    'GET /api/host/homestays': [{ id: 3, name: 'Mây Lang Thang' }, { id: 4, name: 'Nhà Bên Suối' }],
    'GET /api/host/bookings': () => json(200, { data: bookings, meta: { page: 1, limit: 50, total: bookings.length } }),
    'GET /api/host/bookings?status=pending': () => json(200, { data: [], meta: { page: 1, limit: 1, total: bookings.filter((b) => (b as { status: string }).status === 'pending').length } }),
    ...extra,
  })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-05T10:00:00+07:00'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('HostBookingsPage stay actions', () => {
  it('marks a booking the host entered, and cancelling it says to call the guest', async () => {
    setup([{ ...base, guestId: null, guest: { id: null, name: 'Cô Hạnh', phone: null }, status: 'confirmed', checkIn: '2026-12-08', checkOut: '2026-12-10' }])
    renderWithProviders(<HostBookingsPage />, '/host/bookings?status=')
    expect(await screen.findByText('Cô Hạnh')).toBeInTheDocument()
    expect(screen.getByText('Khách gọi điện')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Hủy đơn' }))
    expect(screen.getByText(/bạn cần tự gọi báo cho khách/)).toBeInTheDocument()
  })

  it('a confirmed stay starting today offers check-in and no-show', async () => {
    setup([{ ...base, status: 'confirmed', checkIn: '2026-12-05', checkOut: '2026-12-07' }])
    renderWithProviders(<HostBookingsPage />, '/host/bookings?status=')
    expect(await screen.findByRole('button', { name: 'Nhận phòng' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Không đến' })).toBeInTheDocument()
    expect(screen.getByText(/Khách Hà/)).toBeInTheDocument()
  })

  it('a confirmed stay starting tomorrow offers neither', async () => {
    setup([{ ...base, status: 'confirmed', checkIn: '2026-12-06', checkOut: '2026-12-07' }])
    renderWithProviders(<HostBookingsPage />, '/host/bookings?status=')
    expect(await screen.findByText('HS7K2P9Q')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Nhận phòng' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Không đến' })).not.toBeInTheDocument()
  })

  it('the host cancels a confirmed booking before the guest arrives, with a reason', async () => {
    const sent: unknown[] = []
    setup([{ ...base, status: 'confirmed', checkIn: '2026-12-08', checkOut: '2026-12-10' }], {
      'POST /api/bookings/31/host-cancel': (_path: string, init?: RequestInit) => {
        sent.push(JSON.parse(String(init?.body)))
        return json(200, { data: { ...base, status: 'cancelled' } })
      },
    })
    renderWithProviders(<HostBookingsPage />, '/host/bookings?status=')
    await userEvent.click(await screen.findByRole('button', { name: 'Hủy đơn' }))
    const dialog = screen.getByRole('dialog', { name: 'Hủy đơn đã xác nhận' })
    expect(within(dialog).getByRole('button', { name: 'Hủy đơn' })).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText('Lý do'), 'Hỏng nước')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Hủy đơn' }))
    expect(await screen.findByText('Đã hủy đơn HS7K2P9Q.')).toBeInTheDocument()
    expect(sent).toEqual([{ reason: 'Hỏng nước' }])
  })

  it('a guest who asked to cancel or to move is marked, and the action asks with that in mind', async () => {
    const change = { checkIn: '2026-12-12', checkOut: '2026-12-13', numGuests: 2, totalPrice: 1 }
    setup([
      { ...base, status: 'confirmed', checkIn: '2026-12-05', checkOut: '2026-12-07', cancelRequested: true, dateChangeRequest: null },
      { ...base, id: 32, code: 'HSMOVE01', status: 'confirmed', checkIn: '2026-12-10', checkOut: '2026-12-11', cancelRequested: false, dateChangeRequest: change },
    ])
    renderWithProviders(<HostBookingsPage />, '/host/bookings?status=')
    expect(await screen.findByRole('link', { name: 'Khách xin hủy' })).toHaveAttribute('href', '/host/approvals')
    expect(screen.getByRole('link', { name: 'Khách xin đổi ngày' })).toHaveAttribute('href', '/host/approvals')
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await userEvent.click(screen.getByRole('button', { name: 'Nhận phòng' }))
    expect(confirm.mock.calls[0][0]).toContain('Khách đang xin hủy đơn này')
  })

  it('an in-house stay offers check-out and shows the check-in time', async () => {
    setup([{ ...base, status: 'checked_in', checkIn: '2026-12-04', checkOut: '2026-12-06', checkedInAt: '2026-12-04T07:30:00.000Z' }])
    renderWithProviders(<HostBookingsPage />, '/host/bookings?status=')
    expect(await screen.findByRole('button', { name: 'Trả phòng' })).toBeInTheDocument()
    expect(screen.getByText(/Nhận lúc 14:30 04\/12/)).toBeInTheDocument()
  })

  it('a confirmed stay already past check-out can still be completed', async () => {
    setup([{ ...base, status: 'confirmed', checkIn: '2026-12-02', checkOut: '2026-12-04' }])
    renderWithProviders(<HostBookingsPage />, '/host/bookings?status=')
    expect(await screen.findByRole('button', { name: 'Trả phòng' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Nhận phòng' })).not.toBeInTheDocument()
  })

  it('pressing "Nhận phòng" posts the check-in and refetches', async () => {
    let list = [{ ...base, status: 'confirmed', checkIn: '2026-12-05', checkOut: '2026-12-07' }]
    const spy = setup([], {
      'GET /api/host/bookings': () => json(200, { data: list, meta: { page: 1, limit: 50, total: 1 } }),
      'POST /api/bookings/31/check-in': () => {
        list = [{ ...list[0], status: 'checked_in' }]
        return json(200, { data: list[0] })
      },
    })
    renderWithProviders(<HostBookingsPage />, '/host/bookings?status=')
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(true)
    await userEvent.click(await screen.findByRole('button', { name: 'Nhận phòng' }))
    expect(ask.mock.calls[0][0]).toMatch(/^Khách Hà đã nhận phòng\?[^]*hoàn tác được trong 24 giờ/)
    expect(spy.mock.calls.some(([u, i]) => String(u).endsWith('/bookings/31/check-in') && i?.method === 'POST')).toBe(true)
    expect(await screen.findByRole('button', { name: 'Trả phòng' })).toBeInTheDocument()
    expect(screen.getByText('Khách Hà đã nhận phòng.')).toBeInTheDocument()
  })

  it('a ?code= link shows only that booking, even when the API gives it on a later page', async () => {
    const late = { ...base, id: 32, code: 'HSOTHER1', status: 'confirmed', checkIn: '2026-12-10', checkOut: '2026-12-11' }
    setup([], {
      'GET /api/host/bookings': (url: string) => {
        const row = url.includes('page=2') ? late : { ...base, status: 'confirmed', checkIn: '2026-12-08', checkOut: '2026-12-09' }
        return json(200, { data: [row], meta: { page: 1, limit: 50, total: 51 } })
      },
    })
    renderWithProviders(<HostBookingsPage />, '/host/bookings?code=HSOTHER1')
    expect(await screen.findByText('HSOTHER1')).toBeInTheDocument()
    expect(screen.getByText('Khách Hà')).toBeInTheDocument()
    expect(screen.queryByText('HS7K2P9Q')).not.toBeInTheDocument()
  })
})

describe('undoing a step', () => {
  const NOW = '2026-12-05T02:30:00.000Z'

  it('a check-out pressed by mistake can be taken back from the notice', async () => {
    let current: object = { ...base, status: 'checked_in', checkIn: '2026-12-04', checkOut: '2026-12-06', checkedInAt: '2026-12-03T02:30:00.000Z' }
    setup([], {
      'GET /api/host/bookings': () => json(200, { data: [current], meta: { page: 1, limit: 50, total: 1 } }),
      'POST /api/bookings/31/check-out': () => {
        current = { ...current, status: 'completed', checkedOutAt: NOW }
        return json(200, { data: current })
      },
      'POST /api/bookings/31/undo': () => {
        current = { ...current, status: 'checked_in', checkedOutAt: null }
        return json(200, { data: current })
      },
    })
    renderWithProviders(<HostBookingsPage />, '/host/bookings?status=checked_in')
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await userEvent.click(await screen.findByRole('button', { name: 'Trả phòng' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Hoàn tác trả phòng' }))
    expect(await screen.findByText('Đã hoàn tác. Đơn HS7K2P9Q trở lại “Đang ở”.')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Trả phòng' })).toBeInTheDocument()
  })

  it('is offered on the booking for a day, not later and not for other cancellations', async () => {
    setup([
      { ...base, id: 1, code: 'HSNOSHOW', status: 'cancelled', statusReason: 'Khách không đến', updatedAt: NOW, checkIn: '2026-12-05', checkOut: '2026-12-06' },
      { ...base, id: 2, code: 'HSCHANGE', status: 'cancelled', statusReason: 'đổi lịch', updatedAt: NOW, checkIn: '2026-12-05', checkOut: '2026-12-06' },
      { ...base, id: 3, code: 'HSOLD001', status: 'completed', checkedOutAt: '2026-12-03T02:30:00.000Z', checkIn: '2026-12-01', checkOut: '2026-12-03' },
    ])
    renderWithProviders(<HostBookingsPage />, '/host/bookings?status=')
    expect(await screen.findByRole('button', { name: 'Hoàn tác không đến' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Hoàn tác/ })).toHaveLength(1)
  })
})

describe('HostBookingsPage tabs and search', () => {
  const many = [
    { ...base, id: 1, code: 'HSFAR001', status: 'confirmed', checkIn: '2026-12-20', checkOut: '2026-12-21' },
    { ...base, id: 2, code: 'HSNEAR01', status: 'confirmed', checkIn: '2026-12-06', checkOut: '2026-12-07' },
    { ...base, id: 3, code: 'HSDONE01', status: 'completed', checkIn: '2026-11-01', checkOut: '2026-11-02', guest: { id: 12, name: 'Đỗ Văn Đức', phone: '0911111111' } },
  ]

  it('opens on the confirmed tab when nothing waits, soonest arrival first', async () => {
    setup(many)
    renderWithProviders(<HostBookingsPage />, '/host/bookings')
    await screen.findByText('HSNEAR01')
    expect(screen.getByRole('button', { name: 'Đã xác nhận 2' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByText(/^HS(FAR|NEAR)/).map((e) => e.textContent)).toEqual(['HSNEAR01', 'HSFAR001'])
    expect(screen.queryByText('HSDONE01')).not.toBeInTheDocument()
  })

  it('filters by homestay and by check-in dates, and keeps them when the tab changes', async () => {
    const other = { ...base.room, homestay: { id: 4, name: 'Nhà Bên Suối', province: 'Sa Pa' } }
    setup([...many, { ...base, id: 4, code: 'HSOTHER1', room: other, status: 'confirmed', checkIn: '2026-12-08', checkOut: '2026-12-09' }])
    renderWithProviders(<HostBookingsPage />, '/host/bookings?status=confirmed&homestayId=3&to=2026-12-10')
    expect(await screen.findByText('HSNEAR01')).toBeInTheDocument()
    expect(screen.queryByText('HSOTHER1')).not.toBeInTheDocument()
    expect(screen.queryByText('HSFAR001')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tất cả 2' }))
    expect(await screen.findByText('HSDONE01')).toBeInTheDocument()
    expect(screen.queryByText('HSOTHER1')).not.toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Homestay'), 'Nhà Bên Suối')
    expect(await screen.findByText('HSOTHER1')).toBeInTheDocument()
  })

  it('typing in the middle of the search text keeps the cursor there', async () => {
    setup(many)
    renderWithProviders(<HostBookingsPage />, '/host/bookings')
    await screen.findByText('HSNEAR01')
    const box = screen.getByRole('searchbox', { name: 'Tìm đơn' })
    await userEvent.type(box, 'binh')
    await userEvent.type(box, 'thanh ', { initialSelectionStart: 0, initialSelectionEnd: 0 })
    expect(box).toHaveValue('thanh binh')
  })

  it('finds a guest in any status, without accents', async () => {
    setup(many)
    renderWithProviders(<HostBookingsPage />, '/host/bookings')
    await screen.findByText('HSNEAR01')
    await userEvent.type(screen.getByRole('searchbox', { name: 'Tìm đơn' }), 'van duc')
    expect(await screen.findByText('HSDONE01')).toBeInTheDocument()
    expect(screen.queryByText('HSNEAR01')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tất cả 1' })).toHaveAttribute('aria-pressed', 'true')
  })
})
