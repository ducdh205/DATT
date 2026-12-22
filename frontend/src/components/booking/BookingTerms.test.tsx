import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { addDays, formatDate, todayVn } from '../../lib/format'
import type { Homestay } from '../../lib/types'
import BookingTerms from './BookingTerms'

const homestay = { id: 1, name: 'Nhà A', cancellationPolicy: 'flexible' } as Homestay
const TOO_LATE = /cần chủ nhà duyệt hủy/

describe('BookingTerms', () => {
  it('shows the last free day while it is today or later', () => {
    render(<BookingTerms homestay={homestay} checkIn={addDays(todayVn(), 2)} />)
    expect(screen.getByText(formatDate(todayVn()))).toBeInTheDocument()
    expect(screen.queryByText(TOO_LATE)).not.toBeInTheDocument()
  })

  it('says the host must approve once the last free day is gone', () => {
    render(<BookingTerms homestay={homestay} checkIn={addDays(todayVn(), 1)} />)
    expect(screen.getByText(TOO_LATE)).toBeInTheDocument()
  })

  it('a strict policy is already too late ten days before', () => {
    render(<BookingTerms homestay={{ ...homestay, cancellationPolicy: 'strict' }} checkIn={addDays(todayVn(), 10)} />)
    expect(screen.getByText(TOO_LATE)).toBeInTheDocument()
  })

  it('leaves the cancellation line out when the dates are wrong', () => {
    render(<BookingTerms homestay={homestay} checkIn={null} />)
    expect(screen.queryByText(/Hủy miễn phí/)).not.toBeInTheDocument()
    expect(screen.queryByText(TOO_LATE)).not.toBeInTheDocument()
  })
})
