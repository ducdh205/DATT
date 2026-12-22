import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { DucProvider } from '../../chat/DucContext'
import { renderWithProviders } from '../../test/render'
import { nextWeekend } from '../../lib/stay'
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
  it('shows a picked date as dd/mm/yyyy, whatever the browser language', () => {
    renderHero()
    fireEvent.change(screen.getByLabelText('Nhận phòng'), { target: { value: '2099-03-10' } })
    expect(screen.getByText('10/03/2099')).toBeInTheDocument()
  })

  it('searches with the chosen place, dates and guests', async () => {
    renderHero()
    await userEvent.selectOptions(screen.getByLabelText('Đi đâu?'), 'Hội An')
    setDate('Nhận phòng', '2030-12-20')
    setDate('Trả phòng', '2030-12-22')
    await userEvent.type(screen.getByLabelText('Số khách'), '3')
    await userEvent.click(screen.getByRole('button', { name: /Tìm/ }))
    expect(screen.getByTestId('loc')).toHaveTextContent('/tim-phong?province=H%E1%BB%99i+An&checkIn=2030-12-20&checkOut=2030-12-22&guests=3')
  })

  it('blocks a check-out on or before check-in', async () => {
    renderHero()
    setDate('Nhận phòng', '2030-12-22')
    setDate('Trả phòng', '2030-12-20')
    await userEvent.click(screen.getByRole('button', { name: /Tìm/ }))
    expect(screen.getByText('Ngày trả phòng phải sau ngày nhận phòng.')).toBeInTheDocument()
    expect(screen.getByTestId('loc')).toHaveTextContent(/^\/$/)
  })

  it('fills the check-out with the next day once a check-in is picked', () => {
    renderHero()
    setDate('Nhận phòng', '2099-12-20')
    expect(screen.getByLabelText('Trả phòng')).toHaveValue('2099-12-21')
  })

  it('"Cuối tuần này" fills both dates in one tap', async () => {
    renderHero()
    await userEvent.click(screen.getByRole('button', { name: /Cuối tuần này/ }))
    const { checkIn, checkOut } = nextWeekend()
    expect(screen.getByLabelText('Nhận phòng')).toHaveValue(checkIn)
    expect(screen.getByLabelText('Trả phòng')).toHaveValue(checkOut)
  })

  it('asks for both dates when only check-out is picked (the API rejects half a stay)', async () => {
    renderHero()
    setDate('Trả phòng', '2099-12-20')
    await userEvent.click(screen.getByRole('button', { name: /Tìm/ }))
    expect(screen.getByRole('alert')).toHaveTextContent('Chọn cả ngày nhận và ngày trả phòng.')
    expect(screen.getByTestId('loc')).toHaveTextContent(/^\/$/)
  })

  it('rejects a check-in in the past', async () => {
    renderHero()
    setDate('Nhận phòng', '2020-01-01')
    setDate('Trả phòng', '2020-01-03')
    await userEvent.click(screen.getByRole('button', { name: /Tìm/ }))
    expect(screen.getByRole('alert')).toHaveTextContent('Ngày nhận phòng đã qua.')
    expect(screen.getByTestId('loc')).toHaveTextContent(/^\/$/)
  })

  it('counts guests with + and −, and keeps typed numbers within 1–50', async () => {
    renderHero()
    const guests = screen.getByLabelText('Số khách')
    await userEvent.click(screen.getByRole('button', { name: 'Thêm khách' }))
    expect(guests).toHaveValue('2')
    await userEvent.click(screen.getByRole('button', { name: 'Thêm khách' }))
    expect(guests).toHaveValue('3')
    await userEvent.clear(guests)
    expect(screen.getByRole('button', { name: 'Bớt khách' })).toBeDisabled()
    await userEvent.type(guests, '99')
    expect(guests).toHaveValue('50')
  })

  it('an empty search goes to /tim-phong with no query', async () => {
    renderHero()
    await userEvent.click(screen.getByRole('button', { name: /Tìm/ }))
    expect(screen.getByTestId('loc')).toHaveTextContent(/^\/tim-phong$/)
  })
})
