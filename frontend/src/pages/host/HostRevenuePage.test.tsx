import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { json, mockApi, renderWithProviders } from '../../test/render'
import HostRevenuePage from './HostRevenuePage'

const year = {
  revenue: 9_500_000,
  upcomingRevenue: 1_500_000,
  bookings: 7,
  occupancyRate: 0.214,
  byMonth: [
    { month: '2026-03', revenue: 6_000_000, upcomingRevenue: 0, bookings: 4 },
    { month: '2026-12', revenue: 3_500_000, upcomingRevenue: 1_500_000, bookings: 3 },
  ],
  byHomestay: [
    { id: 3, name: 'Mây Núi', revenue: 7_000_000, upcomingRevenue: 1_500_000, bookings: 5 },
    { id: 4, name: 'Nhà Bên Suối', revenue: 2_500_000, upcomingRevenue: 0, bookings: 2 },
  ],
}
const december = { ...year, revenue: 3_500_000, bookings: 3, byMonth: [year.byMonth[1]], byHomestay: [{ ...year.byHomestay[0], revenue: 3_500_000, bookings: 3 }] }
const empty = { revenue: 0, upcomingRevenue: 0, bookings: 0, occupancyRate: 0, byMonth: [], byHomestay: [] }

let asked: string[]
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-05T10:00:00+07:00'))
  localStorage.setItem('token', 'tok')
  asked = []
  mockApi({
    'GET /api/auth/me': { id: 2, name: 'Sơn', email: 'h@x.vn', role: 'host' },
    'GET /api/host/homestays': [{ id: 3, name: 'Mây Núi', status: 'published' }, { id: 4, name: 'Nhà Bên Suối', status: 'published' }],
    'GET /api/stats/host': (url: string) => {
      const query = new URL(url, 'http://x').searchParams
      asked.push(query.toString())
      if (query.get('from')!.startsWith('2025')) return json(200, { data: empty })
      return json(200, { data: query.get('from') === '2026-12-01' ? december : year })
    },
  })
})
afterEach(() => vi.useRealTimers())

describe('HostRevenuePage', () => {
  it('shows this year: money of guests who came, money still to come, months and homestays', async () => {
    renderWithProviders(<HostRevenuePage />, '/host/revenue')
    expect(await screen.findByText('8.000.000đ')).toBeInTheDocument() // 9.500.000 trừ 1.500.000 chưa đến
    expect(asked).toEqual(['from=2026-01-01&to=2026-12-31'])
    expect(screen.getByRole('link', { name: /1.500.000đ/ })).toHaveAttribute('href', '/host/bookings?status=confirmed&from=2026-01-01&to=2026-12-31')
    expect(screen.getByText('21,4%')).toBeInTheDocument()

    const months = within(screen.getByRole('table', { name: 'Doanh thu từng tháng năm 2026' }))
    expect(months.getAllByRole('row')).toHaveLength(13) // tiêu đề và đủ 12 tháng
    expect(months.getByRole('row', { name: /Tháng 12 2.000.000đ 1.500.000đ/ })).toBeInTheDocument()

    const homestays = within(screen.getByRole('table', { name: 'Doanh thu từng homestay' }))
    expect(homestays.getByRole('row', { name: /Mây Núi/ })).toHaveTextContent('7.000.000đ')
  })

  it('looks at one month and one homestay, the chart keeps the whole year', async () => {
    renderWithProviders(<HostRevenuePage />, '/host/revenue')
    await screen.findByText('8.000.000đ')
    await userEvent.selectOptions(screen.getByLabelText('Tháng'), 'Tháng 12')
    expect(await screen.findByText('2.000.000đ', { selector: 'p' })).toBeInTheDocument()
    expect(asked).toContain('from=2026-12-01&to=2026-12-31')
    expect(screen.getByRole('table', { name: 'Doanh thu từng tháng năm 2026' })).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Homestay'), 'Mây Núi')
    await vi.waitFor(() => expect(asked).toContain('from=2026-12-01&to=2026-12-31&homestayId=3'))
  })

  it('goes back a year, and says when there was nothing', async () => {
    renderWithProviders(<HostRevenuePage />, '/host/revenue')
    await screen.findByText('8.000.000đ')
    await userEvent.click(screen.getByRole('button', { name: 'Năm trước' }))
    expect(await screen.findByText('Chưa có đơn nào nhận phòng trong năm 2025.')).toBeInTheDocument()
  })
})
