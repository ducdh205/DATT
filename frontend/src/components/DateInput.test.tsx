import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { DateInput } from './ui'

/** Giống các trang thật: bỏ qua ngày trống, giữ ngày cũ. */
function Page({ onDay }: { onDay: (day: string) => void }) {
  const [day, setDay] = useState('2026-12-20')
  function change(next: string) {
    onDay(next)
    if (next) setDay(next)
  }
  return <DateInput aria-label="Ngày" value={day} onChange={(e) => change(e.target.value)} />
}

describe('DateInput', () => {
  it('a year can be typed digit by digit: half-typed years stay in the box and are not reported', () => {
    const onDay = vi.fn()
    render(<Page onDay={onDay} />)
    const input = screen.getByLabelText('Ngày')
    for (const typed of ['0002-12-20', '0020-12-20', '0202-12-20']) {
      fireEvent.change(input, { target: { value: typed } })
      expect(input).toHaveValue(typed)
    }
    expect(onDay).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: '2027-12-20' } })
    expect(onDay).toHaveBeenCalledWith('2027-12-20')
    expect(input).toHaveValue('2027-12-20')
  })

  it('leaving a half-typed date puts the last good one back', () => {
    render(<Page onDay={() => {}} />)
    const input = screen.getByLabelText('Ngày')
    fireEvent.change(input, { target: { value: '0020-12-20' } })
    fireEvent.blur(input)
    expect(input).toHaveValue('2026-12-20')
  })
})
