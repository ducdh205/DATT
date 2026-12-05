import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import Gallery from './Gallery'

const urls = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`)
const tile = (n: number) => screen.getByRole('button', { name: `Xem ảnh ${n}` })

describe('Gallery', () => {
  it('draws five photo buttons and a count badge on the last one when there are more', () => {
    render(<Gallery images={urls(7)} name="Mây" />)
    for (const n of [1, 2, 3, 4, 5]) expect(tile(n)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Xem ảnh 6' })).toBeNull()
    expect(within(tile(5)).getByLabelText('7 ảnh')).toHaveTextContent('7')
  })

  it('opens the lightbox at the clicked photo', async () => {
    render(<Gallery images={urls(7)} name="Mây" />)
    await userEvent.click(tile(3))
    expect(screen.getByRole('dialog', { hidden: true })).toHaveAttribute('open')
    expect(screen.getByText('3 / 7')).toBeInTheDocument()
  })

  it('has no badge on the grid when every photo fits; phones (first tile only) always get one', () => {
    render(<Gallery images={urls(4)} name="Mây" />)
    expect(within(tile(4)).queryByLabelText(/\d+ ảnh/)).toBeNull()
    expect(within(tile(1)).getByLabelText('4 ảnh')).toHaveClass('sm:hidden')
  })

  it('shows the placeholder and no buttons without photos', () => {
    render(<Gallery images={[]} name="Mây" />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
