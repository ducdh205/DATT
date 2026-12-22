import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import SectionNav from './SectionNav'

const SECTIONS = [
  { id: 'rooms', label: 'Phòng' },
  { id: 'reviews', label: 'Đánh giá' },
  { id: 'amenities', label: 'Tiện ích' },
]

/** Sections in the DOM so the nav has something to observe. */
function renderNav(onAsk = vi.fn()) {
  render(
    <>
      <SectionNav sections={SECTIONS} onAsk={onAsk} />
      {SECTIONS.map((s) => (
        <section key={s.id} id={s.id} />
      ))}
    </>,
  )
  return onAsk
}

describe('SectionNav', () => {
  it('links every section and has an ask button', async () => {
    const onAsk = renderNav()
    const nav = screen.getByRole('navigation', { name: 'Mục trên trang' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Phòng', '#rooms'],
      ['Đánh giá', '#reviews'],
      ['Tiện ích', '#amenities'],
    ])
    await userEvent.click(screen.getByRole('button', { name: 'Hỏi về chỗ này' }))
    expect(onAsk).toHaveBeenCalledTimes(1)
  })

  it('publishes header + nav height as --detail-sticky so headings and the booking card clear both', () => {
    const header = document.createElement('header')
    Object.defineProperty(header, 'offsetHeight', { value: 113 })
    document.body.prepend(header)
    const navHeight = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this === header ? 113 : this.dataset.sectionNav !== undefined ? 53 : 0
    })
    renderNav()
    expect(document.documentElement.style.getPropertyValue('--detail-sticky')).toBe('166px')
    navHeight.mockRestore()
    header.remove()
  })

  it('of several sections on screen, the top one is current: a short section is not skipped', () => {
    let report: IntersectionObserverCallback = () => {}
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: IntersectionObserverCallback) {
          report = cb
        }
        observe() {}
        disconnect() {}
      },
    )
    renderNav()
    const seen = (id: string, isIntersecting: boolean) => ({ target: document.getElementById(id)!, isIntersecting }) as unknown as IntersectionObserverEntry
    const current = () => screen.getAllByRole('link').find((a) => a.getAttribute('aria-current'))?.textContent
    act(() => report([seen('amenities', true), seen('reviews', true)], {} as IntersectionObserver))
    expect(current()).toBe('Đánh giá')
    act(() => report([seen('reviews', false)], {} as IntersectionObserver))
    expect(current()).toBe('Tiện ích')
    vi.unstubAllGlobals()
  })

  it('marks the section in view as current', () => {
    let report: IntersectionObserverCallback = () => {}
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: IntersectionObserverCallback) {
          report = cb
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    renderNav()
    const link = (name: string) => screen.getByRole('link', { name })
    expect(link('Phòng')).toHaveAttribute('aria-current', 'true')

    const amenities = document.getElementById('amenities')!
    act(() => report([{ target: amenities, isIntersecting: true } as unknown as IntersectionObserverEntry], {} as IntersectionObserver))
    expect(link('Tiện ích')).toHaveAttribute('aria-current', 'true')
    expect(link('Phòng')).not.toHaveAttribute('aria-current')
    vi.unstubAllGlobals()
  })
})
