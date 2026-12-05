import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AMENITY_LABELS } from '../../lib/format'
import type { AmenityCode } from '../../lib/types'
import { mockApi, renderWithProviders } from '../../test/render'
import AmenityGrid from './AmenityGrid'
import SimilarHomestays from './SimilarHomestays'

const ALL = Object.keys(AMENITY_LABELS) as AmenityCode[]

describe('AmenityGrid', () => {
  it('shows 8 amenities, the rest behind "Hiển thị thêm"', async () => {
    renderWithProviders(<AmenityGrid codes={ALL} />)
    const items = () => within(screen.getByRole('list', { name: 'Tiện ích' })).getAllByRole('listitem')
    expect(items()).toHaveLength(8)
    expect(items()[0]).toHaveTextContent('Wi-Fi')
    await userEvent.click(screen.getByRole('button', { name: 'Hiển thị thêm' }))
    expect(items()).toHaveLength(12)
    expect(screen.getByRole('button', { name: 'Thu gọn' })).toBeInTheDocument()
  })

  it('no button when everything fits; nothing at all without amenities', () => {
    const { unmount } = renderWithProviders(<AmenityGrid codes={ALL.slice(0, 5)} />)
    expect(screen.queryByRole('button')).toBeNull()
    unmount()
    const { container } = renderWithProviders(<AmenityGrid codes={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})

const item = (id: number, over = {}) => ({
  id,
  name: `Nhà ${id}`,
  province: 'Đà Lạt',
  district: 'Phường 3',
  coverImage: null,
  minPrice: 450000,
  rating: 4.8,
  reviewCount: 24,
  ...over,
})

describe('SimilarHomestays', () => {
  it('cards link to each homestay with rating, place and the lowest price', async () => {
    mockApi({ 'GET /api/homestays/3/similar': [item(5), item(6, { rating: null, reviewCount: 0, district: null })] })
    renderWithProviders(<SimilarHomestays homestayId={3} />)
    expect(await screen.findByRole('heading', { name: 'Mọi người cũng xem' })).toBeInTheDocument()
    const [first, second] = screen.getAllByRole('link')
    expect(first).toHaveAttribute('href', '/homestays/5')
    expect(first).toHaveTextContent('Nhà 5')
    expect(first).toHaveTextContent('4,8 (24)')
    expect(first).toHaveTextContent('Phường 3, Đà Lạt')
    expect(first).toHaveTextContent('Chỉ từ 450.000đ / đêm')
    expect(second).toHaveTextContent('Mới')
    expect(second).toHaveTextContent('Đà Lạt')
  })

  it('renders nothing when there is nothing to suggest', async () => {
    const spy = mockApi({ 'GET /api/homestays/3/similar': [] })
    const { container } = renderWithProviders(<SimilarHomestays homestayId={3} />)
    await waitFor(() => expect(spy).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 0))
    expect(container).toBeEmptyDOMElement()
  })
})
