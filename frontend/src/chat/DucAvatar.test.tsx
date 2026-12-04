import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import DucAvatar from './DucAvatar'

describe('DucAvatar', () => {
  it('is an image named Đức that carries its mood', () => {
    render(<DucAvatar mood="sorry" />)
    expect(screen.getByRole('img', { name: 'Đức' })).toHaveAttribute('data-mood', 'sorry')
  })

  it('defaults to the greeting mood', () => {
    render(<DucAvatar />)
    expect(screen.getByRole('img', { name: 'Đức' })).toHaveAttribute('data-mood', 'greet')
  })

  it('takes its size in pixels', () => {
    render(<DucAvatar size={28} />)
    expect(screen.getByRole('img', { name: 'Đức' })).toHaveAttribute('width', '28')
  })

  it('is hidden from assistive tech when decorative', () => {
    const { container } = render(<DucAvatar decorative />)
    expect(screen.queryByRole('img')).toBeNull()
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('two avatars on one page do not share gradient ids', () => {
    const { container } = render(
      <>
        <DucAvatar />
        <DucAvatar />
      </>,
    )
    const ids = [...container.querySelectorAll('linearGradient')].map((g) => g.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
