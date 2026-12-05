import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Eyebrow from './Eyebrow'

describe('Eyebrow', () => {
  it('shows the label with a silver rule on each side when centred', () => {
    const { container } = render(<Eyebrow>Điểm đến</Eyebrow>)
    expect(screen.getByText('Điểm đến')).toBeInTheDocument()
    expect(container.querySelectorAll('[aria-hidden]')).toHaveLength(2)
  })

  it('keeps only the leading rule when left-aligned', () => {
    const { container } = render(<Eyebrow align="left">Trợ lý riêng</Eyebrow>)
    expect(container.querySelectorAll('[aria-hidden]')).toHaveLength(1)
  })
})
