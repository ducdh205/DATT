import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Reveal from './Reveal'

afterEach(() => vi.unstubAllGlobals())

describe('Reveal', () => {
  it('shows content at once when IntersectionObserver is missing', () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    render(<Reveal>Xin chào</Reveal>)
    expect(screen.getByText('Xin chào')).toHaveAttribute('data-visible', 'true')
  })

  it('hides until the observer reports it on screen, with the delay as a CSS var', () => {
    let fire: (e: { isIntersecting: boolean }[]) => void = () => {}
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: typeof fire) {
          fire = cb
        }
        observe() {}
        disconnect() {}
        unobserve() {}
      },
    )
    render(<Reveal delay={140}>Xin chào</Reveal>)
    const el = screen.getByText('Xin chào')
    expect(el).toHaveAttribute('data-visible', 'false')
    expect(el.style.getPropertyValue('--reveal-delay')).toBe('140ms')
    act(() => fire([{ isIntersecting: true }]))
    expect(el).toHaveAttribute('data-visible', 'true')
  })
})
