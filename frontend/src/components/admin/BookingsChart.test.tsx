import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import BookingsChart, { axisTop, niceTop } from './BookingsChart'

describe('BookingsChart', () => {
  it('rounds the axis top to a number with a whole half', () => {
    expect([0, 1, 3, 5, 10, 11, 35, 43, 701].map(niceTop)).toEqual([2, 2, 4, 6, 10, 20, 40, 60, 1000])
  })

  it('follows the second-highest day only when one day is far above the rest', () => {
    expect(axisTop([0, 701, 5, 2])).toBe(6)
    expect(axisTop([0, 12, 5, 2])).toBe(20)
    expect(axisTop([0, 0, 701])).toBe(1000)
    expect(axisTop([])).toBe(2)
  })

  it('cuts the outlier bar and writes its real value on it', () => {
    const days = [5, 701, 2].map((count, i) => ({ date: `2026-12-0${i + 1}`, count }))
    render(<BookingsChart days={days} />)
    const bars = screen.getAllByTestId('day-bar')
    expect(within(bars[1]).getByText('701')).toBeInTheDocument()
    expect(screen.getAllByTestId('cut-mark')).toHaveLength(1)
  })
})
