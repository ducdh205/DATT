import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AppRoutes } from '../App'
import { json, mockApi, renderWithProviders } from '../test/render'

function LocationProbe() {
  const loc = useLocation()
  return <output data-testid="loc">{loc.pathname + loc.search}</output>
}

const room = (id: number, hs: number, rating: number) => ({
  id,
  name: `Phòng ${id}`,
  roomType: 'double',
  capacity: 2,
  pricePerNight: 650000,
  amenities: [],
  homestay: { id: hs, name: `Nhà ${hs}`, province: 'Hội An' },
  coverImage: null,
  rating,
  reviewCount: 3,
})

function renderHome(rooms: unknown = [room(1, 2, 4.6)]) {
  mockApi({ 'GET /api/rooms/search': rooms, 'POST /ai/chat': () => new Promise<Response>(() => {}) })
  renderWithProviders(
    <>
      <AppRoutes />
      <LocationProbe />
    </>,
    '/',
  )
}

describe('HomePage (landing)', () => {
  it('leads with the search bar, then destinations, featured, Đức, steps, CTA', async () => {
    renderHome()
    expect(screen.getByRole('form', { name: 'Tìm homestay' })).toBeInTheDocument()
    for (const h of ['Bạn muốn đi đâu?', 'Gặp Đức, hướng dẫn viên AI', 'Đặt phòng trong 3 bước', 'Hành trình tiếp theo của bạn'])
      expect(screen.getByRole('heading', { name: h })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Được yêu thích' })).toBeInTheDocument()
  })

  it('reads the word-by-word headline as one sentence', () => {
    renderHome()
    expect(screen.getByRole('heading', { level: 1, name: 'Ở như người bản địa' })).toBeInTheDocument()
  })

  it('shows the trust strip under the hero', () => {
    renderHome()
    expect(screen.getByText('chủ nhà xác thực')).toBeInTheDocument()
    expect(screen.getByText('100%')).toBeInTheDocument()
  })

  it('quotes the brand promise over a full-width photo, and keeps all 8 destinations', () => {
    renderHome()
    const quote = screen.getByText('Một căn nhà ấm, một chủ nhà hiếu khách, và cả một vùng đất để khám phá.')
    expect(quote.closest('blockquote')).not.toBeNull()
    expect(within(screen.getByRole('group', { name: 'Điểm đến' })).getAllByRole('link')).toHaveLength(8)
  })

  it('a destination tile opens the search page for that province', async () => {
    renderHome()
    await userEvent.click(within(screen.getByRole('group', { name: 'Điểm đến' })).getByRole('link', { name: /Hội An/ }))
    expect(screen.getByTestId('loc')).toHaveTextContent('/tim-phong?province=H%E1%BB%99i+An')
  })

  it('a sample question opens Đức with that question', async () => {
    renderHome()
    await userEvent.click(screen.getByRole('button', { name: 'Hội An 2 đêm, có bữa sáng' }))
    const drawer = await screen.findByRole('dialog', { name: 'Trợ lý Đức' })
    expect(within(drawer).getByText('Hội An 2 đêm, có bữa sáng')).toBeInTheDocument()
  })

  it('featured shows the best room of each province', async () => {
    renderHome((path: string) => {
      const province = new URLSearchParams(path.split('?')[1]).get('province')
      if (province === 'Hội An') return json(200, { data: [room(1, 2, 4.2), room(2, 2, 4.9)] })
      if (province === 'Sa Pa') return json(200, { data: [room(3, 3, 4.5)] })
      return json(200, { data: [] })
    })
    expect(await screen.findByText('Phòng 2')).toBeInTheDocument()
    expect(screen.getByText('Phòng 3')).toBeInTheDocument()
    expect(screen.queryByText('Phòng 1')).toBeNull()
  })

  it('featured carries its eyebrow label and the CTA its new line', async () => {
    renderHome()
    expect(await screen.findByText('Gợi ý cho bạn')).toBeInTheDocument()
    expect(screen.getByText('Chọn một điểm đến, phần còn lại để Đức lo.')).toBeInTheDocument()
    expect(screen.getByText('Sẵn sàng?')).toBeInTheDocument()
  })

  it('invites people who have a house to rent out, with the host role already picked', async () => {
    renderHome()
    await userEvent.click(screen.getByRole('link', { name: 'Đăng homestay' }))
    expect(await screen.findByRole('radio', { name: 'Chủ homestay' })).toBeChecked()
  })

  it('featured hides when there are no rooms', async () => {
    renderHome([])
    await screen.findByRole('heading', { name: 'Hành trình tiếp theo của bạn' })
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByRole('heading', { name: 'Được yêu thích' })).toBeNull()
  })
})
