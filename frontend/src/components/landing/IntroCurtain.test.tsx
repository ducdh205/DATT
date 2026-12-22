import { act, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import IntroCurtain from './IntroCurtain'

const intro = () => document.querySelector('.intro')

beforeEach(() => {
  sessionStorage.clear()
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('IntroCurtain', () => {
  it('plays once, then leaves the page and stays away for the session', () => {
    const { unmount } = render(<IntroCurtain />)
    expect(intro()).toHaveTextContent('HST')
    act(() => void vi.advanceTimersByTime(2500))
    expect(intro()).toBeNull()
    unmount()
    render(<IntroCurtain />)
    expect(intro()).toBeNull()
  })

  it.each([
    ['a click', () => fireEvent.pointerDown(window)],
    ['a key', () => fireEvent.keyDown(window, { key: 'Tab' })],
    ['the wheel', () => fireEvent.wheel(window)],
    ['a swipe', () => fireEvent.touchMove(window)],
  ])('is skipped by %s', (_, doIt) => {
    render(<IntroCurtain />)
    doIt()
    expect(intro()).toBeNull()
  })

  it('does not show under reduced motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduced-motion') }))
    render(<IntroCurtain />)
    expect(intro()).toBeNull()
  })

  it('still shows, without crashing, when sessionStorage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    render(<IntroCurtain />)
    expect(intro()).not.toBeNull()
  })

  it('cleans up when the visitor leaves the page halfway', () => {
    const { unmount } = render(<IntroCurtain />)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
