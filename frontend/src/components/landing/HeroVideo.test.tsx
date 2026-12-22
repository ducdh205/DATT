import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HeroVideo from './HeroVideo'

/** matchMedia where only the queries containing one of `on` match. */
const media = (...on: string[]) =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: on.some((q) => query.includes(q)), media: query }))
const connection = (value: object | undefined) => Object.defineProperty(navigator, 'connection', { value, configurable: true })

const video = () => document.querySelector('video')
const poster = () => document.querySelector('img[src="/media/hero-poster.jpg"]')

let play: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  media()
  connection(undefined)
  play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
})
afterEach(() => vi.unstubAllGlobals())

describe('HeroVideo', () => {
  it('loops a silent film over its poster, also in browsers without navigator.connection', () => {
    render(<HeroVideo />)
    expect(poster()).not.toBeNull()
    expect(video()).toHaveAttribute('src', '/media/hero.mp4')
    expect(video()!.loop).toBe(true)
    expect(video()!.muted).toBe(true)
    expect(video()).toHaveAttribute('playsinline')
    expect(play).toHaveBeenCalled()
  })

  it('takes the small file on phones', () => {
    media('max-width')
    render(<HeroVideo />)
    expect(video()).toHaveAttribute('src', '/media/hero-mobile.mp4')
  })

  it('waits for the page to finish loading before it fetches the film', () => {
    const state = vi.spyOn(document, 'readyState', 'get').mockReturnValue('interactive')
    render(<HeroVideo />)
    expect(video()).toBeNull()
    state.mockReturnValue('complete')
    fireEvent(window, new Event('load'))
    expect(video()).not.toBeNull()
  })

  it('keeps the still photo under reduced motion', () => {
    media('prefers-reduced-motion')
    render(<HeroVideo />)
    expect(poster()).not.toBeNull()
    expect(video()).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it.each([{ saveData: true }, { effectiveType: '2g' }, { effectiveType: 'slow-2g' }, { effectiveType: '3g' }])('keeps the still photo on %o', (c) => {
    connection(c)
    render(<HeroVideo />)
    expect(video()).toBeNull()
  })

  it('falls back to the photo, with no dead button, when the film cannot load', () => {
    render(<HeroVideo />)
    fireEvent.error(video()!)
    expect(video()).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
    expect(poster()).not.toBeNull()
  })

  it('pauses and plays from the button', () => {
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    render(<HeroVideo />)
    fireEvent.play(video()!)
    fireEvent.click(screen.getByRole('button', { name: 'Tạm dừng video nền' }))
    expect(pause).toHaveBeenCalledOnce()
    fireEvent.pause(video()!)
    play.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Chạy video nền' }))
    expect(play).toHaveBeenCalledOnce()
  })

  it('offers to play when the browser refuses to start by itself', async () => {
    play.mockRejectedValue(new DOMException('no autoplay', 'NotAllowedError'))
    render(<HeroVideo />)
    expect(await screen.findByRole('button', { name: 'Chạy video nền' })).toBeInTheDocument()
  })
})
