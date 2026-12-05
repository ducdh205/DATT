import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../App'
import { mockApi, renderWithProviders } from '../test/render'

function renderAt(path: string) {
  mockApi({ 'GET /api/rooms/search': [], 'POST /ai/chat': () => new Promise<Response>(() => {}) })
  renderWithProviders(<AppRoutes />, path)
}

const header = () => screen.getByRole('banner')

function scrollTo(y: number) {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true })
  fireEvent.scroll(window)
}

afterEach(() => scrollTo(0))

describe('Layout', () => {
  it('names the brand HST', () => {
    renderAt('/')
    expect(screen.getByRole('link', { name: 'Trang chủ HST' })).toBeInTheDocument()
    expect(within(screen.getByRole('contentinfo')).getByText(/© \d{4} HST/)).toBeInTheDocument()
  })

  it('lays the header over the hero on the landing page, solid once scrolled', () => {
    renderAt('/')
    expect(header()).toHaveAttribute('data-overlay', 'true')
    scrollTo(2000)
    expect(header()).toHaveAttribute('data-overlay', 'false')
  })

  it('keeps the solid header on other pages even at the top', () => {
    renderAt('/tim-phong')
    expect(header()).toHaveAttribute('data-overlay', 'false')
  })

  it('footer hides "Đơn của tôi" from hosts, who cannot open guest bookings', async () => {
    localStorage.setItem('token', 'tok')
    mockApi({
      'GET /api/auth/me': { id: 5, name: 'Chủ Nhà', email: 'chunha@gmail.com', role: 'host' },
      'GET /api/rooms/search': [],
      'POST /ai/chat': () => new Promise<Response>(() => {}),
    })
    renderWithProviders(<AppRoutes />, '/')
    await screen.findByTestId('current-user')
    expect(within(screen.getByRole('contentinfo')).queryByRole('link', { name: 'Đơn của tôi' })).toBeNull()
    localStorage.removeItem('token')
  })

  it('footer support links go to existing places and can open Đức', async () => {
    renderAt('/')
    const footer = within(screen.getByRole('contentinfo'))
    expect(footer.getByRole('link', { name: 'Tìm phòng' })).toHaveAttribute('href', '/tim-phong')
    expect(footer.getByRole('link', { name: 'Đơn của tôi' })).toHaveAttribute('href', '/bookings')
    await userEvent.click(footer.getByRole('button', { name: 'Trò chuyện với Đức' }))
    expect(await screen.findByRole('dialog', { name: 'Trợ lý Đức' })).toBeInTheDocument()
  })
})
