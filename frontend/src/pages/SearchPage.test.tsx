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

  it('an empty result shows a sorry Đức and an offer to search with him', async () => {
    renderSearch([])
    expect(await screen.findByText('Chưa có phòng phù hợp')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Nhờ Đức tìm giúp' })).toBeInTheDocument()
    expect(screen.getByTestId('duc-empty')).toHaveAttribute('data-mood', 'sorry')
  })
})
