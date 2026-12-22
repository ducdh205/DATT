import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AppRoutes } from '../App'
import { mockApi, renderWithProviders } from '../test/render'

function LocationProbe() {
  const loc = useLocation()
  return <output data-testid="loc">{loc.pathname + loc.search}</output>
}

const room = {
  id: 5,
  name: 'Phòng Hoài Giang',
  roomType: 'double',
  capacity: 2,
  pricePerNight: 650000,
  amenities: ['pool'],
  homestay: { id: 2, name: 'Nhà Sông', province: 'Hội An' },
  coverImage: null,
  rating: 4.6,
  reviewCount: 3,
}

function renderSearch(rooms: unknown[] = [room], path = '/tim-phong') {
  const spy = mockApi({ 'GET /api/rooms/search': rooms, 'POST /ai/chat': () => new Promise<Response>(() => {}) })
  renderWithProviders(
    <>
      <AppRoutes />
      <LocationProbe />
    </>,
    path,
  )
  const searches = () => spy.mock.calls.map(([u]) => String(u)).filter((u) => u.includes('/rooms/search'))
  return { searches }
}

describe('SearchPage', () => {
  it('lives at /tim-phong with the filters open', async () => {
    renderSearch()
    await screen.findByText('Phòng Hoài Giang')
    expect(screen.getByRole('form', { name: 'Bộ lọc tìm phòng' })).toBeVisible()
    expect(screen.getByRole('heading', { level: 1, name: 'Tìm homestay' })).toBeInTheDocument()
  })

  it('sends old home links with filters to the search page, keeping the query', async () => {
    renderSearch([room], '/?province=H%E1%BB%99i+An')
    await screen.findByText('Phòng Hoài Giang')
    expect(screen.getByTestId('loc')).toHaveTextContent('/tim-phong?province=H%E1%BB%99i+An')
    expect(screen.getByRole('heading', { level: 1, name: 'Homestay ở Hội An' })).toBeInTheDocument()
  })


  it('toggles an amenity from the category chips', async () => {
    renderSearch()
    await screen.findByText('Phòng Hoài Giang')
    await userEvent.click(within(screen.getByRole('group', { name: 'Danh mục' })).getByRole('button', { name: /Hồ bơi/ }))
    expect(screen.getByTestId('loc')).toHaveTextContent('amenities=pool')
  })

  it('sets a price range from one select and counts it on the filter button', async () => {
    renderSearch()
    await screen.findByText('Phòng Hoài Giang')
    const form = screen.getByRole('form', { name: 'Bộ lọc tìm phòng' })
    await userEvent.selectOptions(within(form).getByLabelText('Giá mỗi đêm'), 'Dưới 1 triệu')
    await userEvent.click(within(form).getByRole('button', { name: 'Tìm phòng' }))
    expect(screen.getByTestId('loc')).toHaveTextContent('maxPrice=1000000')
    expect(screen.getByTestId('loc')).not.toHaveTextContent('minPrice')
    expect(screen.getByRole('button', { name: /Bộ lọc/ })).toHaveTextContent('1')
  })

  it('sorts by price and keeps the filters', async () => {
    const { searches } = renderSearch([room, { ...room, id: 6, name: 'Phòng Hai' }], '/tim-phong?guests=2')
    await screen.findByText('Phòng Hai')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sắp xếp' }), 'Giá thấp trước')
    expect(screen.getByTestId('loc')).toHaveTextContent('guests=2&sort=price_asc')
    expect(searches().at(-1)).toContain('sort=price_asc')
  })

  it('"Xoá lọc" drops every filter', async () => {
    renderSearch([room], '/tim-phong?province=H%E1%BB%99i+An&amenities=pool')
    await screen.findByText('Phòng Hoài Giang')
    await userEvent.click(screen.getByRole('button', { name: 'Xoá lọc' }))
    expect(screen.getByTestId('loc')).toHaveTextContent(/^\/tim-phong$/)
    expect(screen.queryByRole('button', { name: 'Xoá lọc' })).toBeNull()
  })

  it('loads the next page with "Xem thêm"', async () => {
    const page = (p: number) => new Response(JSON.stringify({ data: [{ ...room, id: p, name: `Phòng ${p}` }], meta: { page: p, limit: 1, total: 2 } }))
    const spy = mockApi({ 'GET /api/rooms/search': (path: string) => page(path.includes('page=2') ? 2 : 1) })
    renderWithProviders(<AppRoutes />, '/tim-phong')
    await screen.findByText('Phòng 1')
    await userEvent.click(screen.getByRole('button', { name: 'Xem thêm (còn 1 phòng)' }))
    expect(await screen.findByText('Phòng 2')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Xem thêm/ })).toBeNull()
    expect(spy.mock.calls.some(([u]) => String(u).includes('page=2'))).toBe(true)
  })

  it('an empty result shows a sorry Đức and an offer to search with him', async () => {
    renderSearch([])
    expect(await screen.findByText('Chưa có phòng phù hợp')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Nhờ Đức tìm giúp' })).toBeInTheDocument()
    expect(screen.getByTestId('duc-empty')).toHaveAttribute('data-mood', 'sorry')
  })
})
