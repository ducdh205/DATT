import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { addDays, formatDate, todayVn } from '../lib/format'
import { json, mockApi, renderWithProviders } from '../test/render'
import MyBookingsPage from './MyBookingsPage'

const inDays = (n: number) => addDays(todayVn(), n)

const booking = {
  id: 31,
  code: 'HS7K2P9Q',
  roomId: 12,
  guestId: 11,
  checkIn: inDays(20),
  checkOut: inDays(22),
  numGuests: 2,
  totalPrice: 1400000,
  status: 'confirmed',
  review: null as { id: number; rating: number; comment: string; canEdit: boolean } | null,
  createdAt: '2026-12-01T00:00:00.000Z',
  room: { id: 12, name: 'Deluxe Đồi Thông', capacity: 3, homestay: { id: 3, name: 'Mây Lang Thang', province: 'Đà Lạt', cancellationPolicy: 'moderate', address: '12 Trại Mát', checkInTime: '15:00', checkOutTime: '11:00' } },
}
type Row = typeof booking & { cancelRequested?: boolean; dateChangeRequest?: object | null; host?: { name: string; phone: string } }

/** Mock the page's calls; `list` is read on every request so a test can change it. */
function mockPage(list: () => Row[], more: Record<string, unknown> = {}) {
  mockApi({
    'GET /api/auth/me': { id: 11, name: 'Hà', email: 'g@x.vn', role: 'guest' },
    'GET /api/bookings/mine': () => json(200, { data: list(), meta: { page: 1, limit: 50, total: list().length } }),
    ...more,
  })
}

describe('MyBookingsPage', () => {
  beforeEach(() => localStorage.setItem('token', 'tok'))

  it('opens on the upcoming trips, soonest first, with countdown, address and times', async () => {
    mockPage(() => [
      { ...booking, id: 1, code: 'HSCANCEL', status: 'cancelled' },
      { ...booking, id: 2, code: 'HSLATER1' },
      { ...booking, id: 3, code: 'HSSOONER', checkIn: inDays(1), checkOut: inDays(2) },
    ])
    renderWithProviders(<MyBookingsPage />)
    const cards = await screen.findAllByRole('article')
    expect(cards).toHaveLength(2)
    expect(within(cards[0]).getByText('Ngày mai')).toBeInTheDocument()
    expect(within(cards[1]).getByText('Còn 20 ngày')).toBeInTheDocument()
    expect(within(cards[1]).getByText(new RegExp(formatDate(inDays(20)) + '$'))).toBeInTheDocument() // có cả năm
    expect(await within(cards[0]).findByRole('link', { name: '12 Trại Mát, Đà Lạt' })).toBeInTheDocument()
    expect(within(cards[0]).getByText('từ 15:00')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: /Đã hủy/ }))
    expect(screen.getAllByRole('article')).toHaveLength(1)
  })

  it('offers a search when there is no trip', async () => {
    mockPage(() => [])
    renderWithProviders(<MyBookingsPage />)
    expect(await screen.findByRole('link', { name: /Tìm homestay/ })).toHaveAttribute('href', '/tim-phong')
    expect(screen.queryByRole('tab')).toBeNull()
  })

  it('cancels at once while it is free', async () => {
    let status = 'confirmed'
    mockPage(() => [{ ...booking, status }], {
      'POST /api/bookings/31/cancel': () => {
        status = 'cancelled'
        return json(200, { data: { status: 'cancelled' } })
      },
    })
    renderWithProviders(<MyBookingsPage />)
    expect(await screen.findByText(/Hủy miễn phí đến hết/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Hủy đơn' }))
    await userEvent.click(screen.getByRole('button', { name: 'Xác nhận hủy' }))
    expect(await screen.findByText('Đã hủy đơn HS7K2P9Q')).toBeInTheDocument()
    expect(await screen.findByText('Bạn chưa có chuyến nào sắp tới')).toBeInTheDocument()
  })

  it('a paused homestay: the guest is told, keeps the address and phone, and can cancel at once', async () => {
    mockPage(() => [{ ...booking, checkIn: inDays(2), checkOut: inDays(4), homestayPaused: true, host: { name: 'Bùi Thị An', phone: '0900000001' } } as Row])
    renderWithProviders(<MyBookingsPage />)
    expect(await screen.findByText(/đang tạm ngừng trên HST.*hãy gọi chủ nhà/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '12 Trại Mát, Đà Lạt' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Mây Lang Thang' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Sửa đơn' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Hủy đơn' }))
    expect(screen.getByRole('button', { name: 'Xác nhận hủy' })).toBeInTheDocument()
  })

  it('sends a late cancel to the host with the reason, and offers no date change', async () => {
    const sent: unknown[] = []
    mockPage(() => [{ ...booking, checkIn: inDays(2), checkOut: inDays(4), cancelRequested: sent.length > 0, host: { name: 'Bùi Thị An', phone: '0900000001' } }], {
      'POST /api/bookings/31/cancel': (_path: string, init?: RequestInit) => {
        sent.push(JSON.parse(String(init?.body)))
        return json(202, { data: { status: 'pending_approval', approvalRequest: { id: 5 } } })
      },
    })
    renderWithProviders(<MyBookingsPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Hủy đơn' }))
    expect(screen.queryByRole('button', { name: 'Sửa đơn' })).toBeNull()
    await userEvent.type(screen.getByLabelText('Lý do hủy'), 'Con ốm')
    await userEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }))
    expect(await screen.findByText('Chờ chủ nhà duyệt hủy')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Bùi Thị An · 0900000001' })).toHaveAttribute('href', 'tel:0900000001')
    expect(sent).toEqual([{ reason: 'Con ốm' }])
    expect(screen.queryByRole('button', { name: 'Hủy đơn' })).toBeNull()
  })

  it('a confirmed booking: new dates are a request, and the old dates stay on the card', async () => {
    const sent: unknown[] = []
    const change = { checkIn: inDays(20), checkOut: inDays(23), numGuests: 2, totalPrice: 2100000 }
    mockPage(() => [{ ...booking, dateChangeRequest: sent.length > 0 ? change : null }], {
      'GET /api/rooms/12/availability': { available: true, nights: 3, totalPrice: 2100000 },
      'PATCH /api/bookings/31': (_path: string, init?: RequestInit) => {
        sent.push(JSON.parse(String(init?.body)))
        return json(202, { data: { ...booking, dateChangeRequest: change } })
      },
    })
    renderWithProviders(<MyBookingsPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Sửa đơn' }))
    fireEvent.change(screen.getByLabelText('Trả phòng'), { target: { value: inDays(23) } })
    expect(await screen.findByText(/giữ ngày cũ cho tới khi chủ nhà đồng ý/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu đổi ngày' }))
    expect(await screen.findByText(/Đã gửi yêu cầu đổi ngày/)).toBeInTheDocument()
    expect(await screen.findByText('Chờ chủ nhà duyệt đổi ngày')).toBeInTheDocument()
    expect(screen.getByText(/2.100.000đ/)).toBeInTheDocument()
    expect(screen.getByText('1.400.000đ')).toBeInTheDocument() // giá của đơn chưa đổi
    expect(screen.queryByRole('button', { name: 'Sửa đơn' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Hủy đơn' })).toBeInTheDocument()
  })

  it('changes the dates of a pending booking after showing the new price', async () => {
    const sent: unknown[] = []
    mockPage(() => [{ ...booking, status: 'pending' }], {
      'GET /api/rooms/12/availability': { available: true, nights: 3, totalPrice: 2100000 },
      'PATCH /api/bookings/31': (_path: string, init?: RequestInit) => {
        sent.push(JSON.parse(String(init?.body)))
        return json(200, { data: { ...booking, status: 'pending' } })
      },
    })
    renderWithProviders(<MyBookingsPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Sửa đơn' }))
    expect(screen.getByRole('button', { name: 'Lưu thay đổi' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Trả phòng'), { target: { value: inDays(23) } })
    expect(await screen.findByText('2.100.000đ')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
    expect(await screen.findByText('Đã đổi ngày, chờ chủ nhà xác nhận')).toBeInTheDocument()
    expect(sent).toEqual([{ checkIn: inDays(20), checkOut: inDays(23), numGuests: 2 }])
  })

  it('shows an in-house stay as "Đang ở" without a cancel button', async () => {
    mockPage(() => [{ ...booking, status: 'checked_in', checkIn: inDays(-1), checkOut: inDays(1) }])
    renderWithProviders(<MyBookingsPage />)
    expect(await screen.findByText('Đang ở')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hủy đơn' })).toBeNull()
  })

  it('finds the stays left to review and sends one', async () => {
    const sent: unknown[] = []
    const stay = { ...booking, status: 'completed', checkIn: '2026-11-02', checkOut: '2026-11-04' }
    let review: Row['review'] = null
    mockPage(() => [{ ...stay, id: 41, review: { id: 8, rating: 5, comment: 'Thích', canEdit: false } }, { ...stay, id: 40, review }], {
      'POST /api/reviews': (_path: string, init?: RequestInit) => {
        sent.push(JSON.parse(String(init?.body)))
        review = { id: 9, rating: 4, comment: 'Rất sạch', canEdit: true }
        return json(201, { data: { id: 1 } })
      },
    })
    renderWithProviders(<MyBookingsPage />)
    await userEvent.click(await screen.findByRole('tab', { name: /Đã ở/ }))
    expect(screen.getByText('Tháng 11/2026')).toBeInTheDocument()
    expect(screen.getAllByRole('article')).toHaveLength(2)
    await userEvent.click(screen.getByRole('button', { name: /Chưa đánh giá/ }))
    expect(screen.getAllByRole('article')).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Đánh giá' }))
    await userEvent.type(screen.getByLabelText('Nhận xét'), 'Rất sạch')
    expect(screen.getAllByRole('radio', { checked: false })).toHaveLength(5) // không chấm sẵn sao thay khách
    expect(screen.getByRole('button', { name: 'Gửi đánh giá' })).toBeDisabled()
    await userEvent.click(screen.getByRole('radio', { name: '4 sao' }))
    await userEvent.click(screen.getByRole('button', { name: 'Gửi đánh giá' }))
    expect(await screen.findByText('Cảm ơn bạn đã đánh giá')).toBeInTheDocument()
    expect(sent).toEqual([{ bookingId: 40, rating: 4, comment: 'Rất sạch' }])
    expect(await screen.findAllByRole('article')).toHaveLength(2)
  })

  it('a sent review can be corrected until the host has replied', async () => {
    const sent: unknown[] = []
    const stay = { ...booking, status: 'completed', checkIn: '2026-11-02', checkOut: '2026-11-04' }
    let review = { id: 9, rating: 1, comment: 'Bấm nhầm', canEdit: true }
    mockPage(() => [{ ...stay, id: 40, review }, { ...stay, id: 41, review: { id: 8, rating: 5, comment: 'Thích', canEdit: false } }], {
      'PATCH /api/reviews/9': (_path: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body))
        sent.push(body)
        review = { ...review, ...body }
        return json(200, { data: review })
      },
    })
    renderWithProviders(<MyBookingsPage />)
    await userEvent.click(await screen.findByRole('tab', { name: /Đã ở/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Sửa đánh giá' })) // chỉ một nút: đơn kia đã được trả lời
    expect(screen.getByRole('radio', { name: '1 sao' })).toBeChecked()
    expect(screen.getByLabelText('Nhận xét')).toHaveValue('Bấm nhầm')
    await userEvent.click(screen.getByRole('radio', { name: '5 sao' }))
    await userEvent.click(screen.getByRole('button', { name: 'Lưu đánh giá' }))
    expect(await screen.findByText('Đã sửa đánh giá')).toBeInTheDocument()
    expect(sent).toEqual([{ rating: 5, comment: 'Bấm nhầm' }])
    expect(screen.queryByRole('form', { name: 'Đánh giá chuyến đi' })).toBeNull()
  })

  it('shows ten past stays at a time', async () => {
    const stay = { ...booking, status: 'completed', checkIn: '2026-11-02', checkOut: '2026-11-04' }
    mockPage(() => Array.from({ length: 12 }, (_, i) => ({ ...stay, id: i + 1 })))
    renderWithProviders(<MyBookingsPage />)
    await userEvent.click(await screen.findByRole('tab', { name: /Đã ở/ }))
    expect(screen.getAllByRole('article')).toHaveLength(10)
    await userEvent.click(screen.getByRole('button', { name: 'Xem thêm 2 đơn' }))
    expect(screen.getAllByRole('article')).toHaveLength(12)
  })

  it('loads every page, so old trips and the counts are complete', async () => {
    const row = (id: number) => ({ ...booking, id, code: `HS${id}`, status: 'cancelled' })
    mockPage(() => [], {
      'GET /api/bookings/mine': (path: string) => {
        const page = Number(new URLSearchParams(path.split('?')[1]).get('page'))
        const rows = page === 1 ? Array.from({ length: 50 }, (_, i) => row(i + 1)) : [row(51), row(52)]
        return json(200, { data: rows, meta: { page, limit: 50, total: 52 } })
      },
    })
    renderWithProviders(<MyBookingsPage />)
    expect(await screen.findByRole('tab', { name: /^Đã hủy\s*52$/ })).toBeInTheDocument()
  })

  it('a waiting cancel request can be taken back', async () => {
    let waiting = true
    mockPage(() => [{ ...booking, checkIn: inDays(2), checkOut: inDays(4), cancelRequested: waiting }], {
      'POST /api/bookings/31/withdraw': () => {
        waiting = false
        return json(200, { data: {} })
      },
    })
    renderWithProviders(<MyBookingsPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Rút lại yêu cầu' }))
    expect(await screen.findByText('Đã rút lại yêu cầu, đơn giữ như cũ')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Hủy đơn' })).toBeInTheDocument()
  })

  it('says when the host refused, with the reason', async () => {
    mockPage(() => [{ ...booking, refusedRequest: { type: 'date_change', reason: 'Kín phòng' } } as Row])
    renderWithProviders(<MyBookingsPage />)
    expect(await screen.findByText('Chủ nhà không đồng ý đổi ngày: Kín phòng. Đơn vẫn giữ như cũ.')).toBeInTheDocument()
  })

  it('new dates that are taken are refused before saving', async () => {
    mockPage(() => [{ ...booking, status: 'pending' }], { 'GET /api/rooms/12/availability': { available: false, nights: 2, totalPrice: 1 } })
    renderWithProviders(<MyBookingsPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Sửa đơn' }))
    fireEvent.change(screen.getByLabelText('Nhận phòng'), { target: { value: inDays(21) } })
    expect(await screen.findByText(/Phòng đã có người đặt/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lưu thay đổi' })).toBeDisabled()
  })

  it('an old trip still shows its code, the host phone, the note and who cancelled', async () => {
    mockPage(() => [
      { ...booking, id: 1, code: 'HSDONE01', status: 'completed', review: { id: 8, rating: 5, comment: 'Thích', canEdit: false }, note: 'Đến muộn', host: { name: 'Bùi Thị An', phone: '0900000001' } } as Row,
      { ...booking, id: 2, code: 'HSOFF001', status: 'cancelled', statusReason: 'Chủ nhà hủy: hỏng nước' } as Row,
      { ...booking, id: 3, code: 'HSOFF002', status: 'cancelled', statusReason: 'bận việc' } as Row,
    ])
    renderWithProviders(<MyBookingsPage />)
    await userEvent.click(await screen.findByRole('tab', { name: /Đã ở/ }))
    expect(screen.getByText('HSDONE01')).toBeInTheDocument()
    expect(screen.getByText('Ghi chú của bạn: Đến muộn')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Bùi Thị An · 0900000001' })).toHaveAttribute('href', 'tel:0900000001')
    await userEvent.click(screen.getByRole('tab', { name: /Đã hủy/ }))
    expect(screen.getByText('Chủ nhà hủy: hỏng nước')).toBeInTheDocument()
    expect(screen.getByText('Bạn đã hủy: bận việc')).toBeInTheDocument()
  })
})
