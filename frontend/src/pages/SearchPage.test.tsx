import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AppRoutes } from '../App'
import { mockApi, renderWithProviders } from '../test/render'

function LocationProbe() {
  const loc = useLocation()
  return <output data-testid="loc">{loc.search}</output>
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

function renderHome(rooms: unknown[] = [room]) {
  const spy = mockApi({ 'GET /api/rooms/search': rooms, 'POST /ai/chat': () => new Promise<Response>(() => {}) })
  renderWithProviders(
    <>
      <AppRoutes />
      <LocationProbe />
    </>,
    '/',
  )
  const searches = () => spy.mock.calls.map(([u]) => String(u)).filter((u) => u.includes('/rooms/search'))
  return { searches }
}

describe('SearchPage (home)', () => {
  it('filters by province when a destination tile is clicked', async () => {
    const { searches } = renderHome()
    await screen.findByText('Phòng Hoài Giang')
    await userEvent.click(within(screen.getByRole('group', { name: 'Điểm đến' })).getByRole('button', { name: /Hội An/ }))
    expect(screen.getByTestId('loc')).toHaveTextContent('province=H%E1%BB%99i+An')
    await waitFor(() => expect(searches().at(-1)).toContain('province=H%E1%BB%99i+An'))
  })

  it('toggles an amenity from the category chips', async () => {
    renderHome()
    await screen.findByText('Phòng Hoài Giang')
    await userEvent.click(within(screen.getByRole('group', { name: 'Danh mục' })).getByRole('button', { name: /Hồ bơi/ }))
    expect(screen.getByTestId('loc')).toHaveTextContent('amenities=pool')
  })

  it('the ask box hands the question to Đức and opens the drawer', async () => {
    renderHome()
    await userEvent.type(screen.getByLabelText('Câu hỏi cho Đức'), 'Hội An có hồ bơi{Enter}')
    const drawer = await screen.findByRole('dialog', { name: 'Trợ lý Đức' })
    expect(within(drawer).getByText('Hội An có hồ bơi')).toBeInTheDocument()
    expect(screen.getByLabelText('Câu hỏi cho Đức')).toHaveValue('')
  })

  it('an empty result shows a sorry Đức and an offer to search with him', async () => {
    renderHome([])
    expect(await screen.findByText('Chưa có phòng phù hợp')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Nhờ Đức tìm giúp' })).toBeInTheDocument()
    expect(screen.getByTestId('duc-empty')).toHaveAttribute('data-mood', 'sorry')
  })
})
