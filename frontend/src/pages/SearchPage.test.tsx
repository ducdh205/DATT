import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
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

  it('toggles an amenity from the quick chips', async () => {
    renderSearch()
    await screen.findByText('Phòng Hoài Giang')
    await userEvent.click(within(screen.getByRole('group', { name: 'Lọc nhanh' })).getByRole('button', { name: /Hồ bơi/ }))
    expect(screen.getByTestId('loc')).toHaveTextContent('amenities=pool')
  })

  it('searches as soon as a price range is picked and counts it on the filter button', async () => {
    renderSearch()
    await screen.findByText('Phòng Hoài Giang')
    const form = screen.getByRole('form', { name: 'Bộ lọc tìm phòng' })
    await userEvent.selectOptions(within(form).getByLabelText('Giá mỗi đêm'), 'Dưới 1 triệu')
    expect(screen.getByTestId('loc')).toHaveTextContent('maxPrice=1000000')
    expect(screen.getByTestId('loc')).not.toHaveTextContent('minPrice')
    expect(screen.getByRole('button', { name: /Bộ lọc/ })).toHaveTextContent('1')
  })

  it('keeps rooms of the same homestay apart, except when sorted by price', async () => {
    const hs = (id: number) => ({ ...room.homestay, id })
    const rooms = [room, { ...room, id: 6, name: 'Phòng Hai' }, { ...room, id: 7, name: 'Phòng Ba', homestay: hs(3) }]
    renderSearch(rooms)
    await screen.findByText('Phòng Hai')
    const names = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(names()).toEqual(['Phòng Hoài Giang', 'Phòng Ba', 'Phòng Hai'])
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sắp xếp' }), 'Giá thấp trước')
    await waitFor(() => expect(names()).toEqual(['Phòng Hoài Giang', 'Phòng Hai', 'Phòng Ba']))
  })

  it('picking a check-in searches one night at once; half a stay waits with a hint and is never sent', async () => {
    const { searches } = renderSearch()
    await screen.findByText('Phòng Hoài Giang')
    const set = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
    set('Nhận phòng', '2099-03-10')
    expect(screen.getByTestId('loc')).toHaveTextContent('checkIn=2099-03-10&checkOut=2099-03-11')
    set('Trả phòng', '')
    expect(screen.getByRole('alert')).toHaveTextContent('Chọn cả ngày nhận và ngày trả phòng.')
    // Other filters still work and the half-typed dates stay in the form.
    await userEvent.click(screen.getByRole('button', { name: 'Hồ bơi' }))
    expect(screen.getByTestId('loc')).toHaveTextContent('checkOut=2099-03-11&amenities=pool')
    expect(screen.getByLabelText('Trả phòng')).toHaveValue('')
    expect(searches().every((u) => u.includes('checkIn') === u.includes('checkOut'))).toBe(true)
  })

  it('counts every quick tap, even before the URL has caught up', async () => {
    renderSearch()
    await screen.findByText('Phòng Hoài Giang')
    act(() => {
      screen.getByRole('button', { name: 'Hồ bơi' }).click()
      screen.getByRole('button', { name: 'Ăn sáng' }).click()
    })
    expect(screen.getByTestId('loc')).toHaveTextContent('amenities=pool%2Cbreakfast')
    const more = screen.getByRole('button', { name: 'Thêm khách' })
    await userEvent.dblClick(more)
    expect(screen.getByTestId('loc')).toHaveTextContent('guests=3')
  })

  it('removes one filter at a time and carries dates and guests to the room', async () => {
    renderSearch([room], '/tim-phong?province=H%E1%BB%99i+An&checkIn=2099-03-10&checkOut=2099-03-12&guests=2')
    const link = (await screen.findByText('Phòng Hoài Giang')).closest('a')
    expect(link).toHaveAttribute('href', '/homestays/2?checkIn=2099-03-10&checkOut=2099-03-12&guests=2#room-5')
    await userEvent.click(screen.getByRole('button', { name: 'Bỏ lọc 10/03 – 12/03' }))
    expect(screen.getByTestId('loc')).toHaveTextContent('/tim-phong?province=H%E1%BB%99i+An&guests=2')
    expect(screen.getByLabelText('Nhận phòng')).toHaveValue('')
  })

  it('an old link with past dates or bad values still shows rooms, and says why', async () => {
    const { searches } = renderSearch([room], '/tim-phong?checkIn=2020-01-01&checkOut=2020-01-03&guests=99&minPrice=abc&sort=x&amenities=pool,nope')
    expect(await screen.findByText('Phòng Hoài Giang')).toBeInTheDocument()
    expect(screen.getByText(/Ngày nhận phòng đã qua/)).toBeInTheDocument()
    expect(searches()).toEqual([expect.stringMatching(/search\?amenities=pool&page=1&limit=30$/)])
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
