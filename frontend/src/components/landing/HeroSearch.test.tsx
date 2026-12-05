import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { DucProvider } from '../../chat/DucContext'
import { renderWithProviders } from '../../test/render'
import HeroSearch from './HeroSearch'

function LocationProbe() {
  const loc = useLocation()
  return <output data-testid="loc">{loc.pathname + loc.search}</output>
}

function renderHero() {
  renderWithProviders(
    <DucProvider>
      <HeroSearch />
      <LocationProbe />
    </DucProvider>,
  )
}

const setDate = (label: string, v: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: v } })

describe('HeroSearch', () => {
  it('keeps the province list light: only the date pickers use the dark colour scheme', () => {
    renderHero()
    expect(screen.getByLabelText('Đi đâu?').className).not.toMatch(/color-scheme:dark/)
    expect(screen.getByLabelText('Nhận phòng').className).toMatch(/color-scheme:dark/)
  })

  it('searches with the chosen place, dates and guests', async () => {
    renderHero()
    await userEvent.selectOptions(screen.getByLabelText('Đi đâu?'), 'Hội An')
    setDate('Nhận phòng', '2026-12-20')
    setDate('Trả phòng', '2026-12-22')
    await userEvent.type(screen.getByLabelText('Số khách'), '3')
    await userEvent.click(screen.getByRole('button', { name: /Tìm/ }))
    expect(screen.getByTestId('loc')).toHaveTextContent('/tim-phong?province=H%E1%BB%99i+An&checkIn=2026-12-20&checkOut=2026-12-22&guests=3')
  })

  it('blocks a check-out on or before check-in', async () => {
    renderHero()
    setDate('Nhận phòng', '2026-12-22')
    setDate('Trả phòng', '2026-12-20')
    await userEvent.click(screen.getByRole('button', { name: /Tìm/ }))
    expect(screen.getByText('Ngày trả phòng phải sau ngày nhận phòng.')).toBeInTheDocument()
    expect(screen.getByTestId('loc')).toHaveTextContent(/^\/$/)
  })

  it('asks for both dates when only check-in is picked (the API rejects half a stay)', async () => {
    renderHero()
    setDate('Nhận phòng', '2099-12-20')
    await userEvent.click(screen.getByRole('button', { name: /Tìm/ }))
    expect(screen.getByRole('alert')).toHaveTextContent('Chọn cả ngày nhận và ngày trả phòng.')
    expect(screen.getByTestId('loc')).toHaveTextContent(/^\/$/)
  })

  it('rejects a check-in in the past and guests outside 1–50', async () => {
    renderHero()
    setDate('Nhận phòng', '2020-01-01')
    setDate('Trả phòng', '2020-01-03')
    await userEvent.click(screen.getByRole('button', { name: /Tìm/ }))
    expect(screen.getByRole('alert')).toHaveTextContent('Ngày nhận phòng không được trước hôm nay.')
    setDate('Nhận phòng', '')
    setDate('Trả phòng', '')
    await userEvent.type(screen.getByLabelText('Số khách'), '0')
    await userEvent.click(screen.getByRole('button', { name: /Tìm/ }))
    expect(screen.getByRole('alert')).toHaveTextContent('Số khách từ 1 đến 50.')
    expect(screen.getByTestId('loc')).toHaveTextContent(/^\/$/)
  })

  it('an empty search goes to /tim-phong with no query', async () => {
    renderHero()
    await userEvent.click(screen.getByRole('button', { name: /Tìm/ }))
    expect(screen.getByTestId('loc')).toHaveTextContent(/^\/tim-phong$/)
  })
})
