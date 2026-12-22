import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Lightbox from './Lightbox'

const IMAGES = ['a', 'b', 'c']
const shown = () => screen.getByRole('img', { name: /Mây, ảnh \d+ \/ 3/ })

function setup(index: number | null = 1) {
  const onClose = vi.fn()
  const view = render(<Lightbox images={IMAGES} name="Mây" index={index} onClose={onClose} />)
  return { onClose, ...view }
}

describe('Lightbox', () => {
  it('opens at the given photo and shows "2 / 3"', () => {
    setup(1)
    expect(screen.getByRole('dialog', { hidden: true })).toHaveAttribute('open')
    expect(shown()).toHaveAttribute('src', 'b')
    expect(screen.getByText('2 / 3')).toBeInTheDocument()
  })

  it('next/prev buttons and arrow keys move, wrapping at both ends', async () => {
    setup(0)
    const dialog = screen.getByRole('dialog', { hidden: true })
    fireEvent.keyDown(dialog, { key: 'ArrowLeft' })
    expect(screen.getByText('3 / 3')).toBeInTheDocument()
    fireEvent.keyDown(dialog, { key: 'ArrowRight' })
    expect(screen.getByText('1 / 3')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ảnh sau', hidden: true }))
    expect(screen.getByText('2 / 3')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ảnh trước', hidden: true }))
    await userEvent.click(screen.getByRole('button', { name: 'Ảnh trước', hidden: true }))
    expect(screen.getByText('3 / 3')).toBeInTheDocument()
  })

  it('a swipe changes the photo; a tap or a pinch does not', () => {
    setup(0)
    const swipe = (from: number, to: number, fingers = 1) => {
      fireEvent.touchStart(shown(), { touches: Array(fingers).fill({ clientX: from }) })
      fireEvent.touchEnd(shown(), { changedTouches: [{ clientX: to }] })
    }
    swipe(200, 100)
    expect(screen.getByText('2 / 3')).toBeInTheDocument()
    swipe(100, 200)
    expect(screen.getByText('1 / 3')).toBeInTheDocument()
    swipe(200, 190)
    swipe(200, 100, 2)
    expect(screen.getByText('1 / 3')).toBeInTheDocument()
  })

  it('clicking a thumbnail jumps to it; the current one has aria-current="true"', async () => {
    setup(0)
    const third = screen.getByRole('button', { name: 'Xem ảnh 3', hidden: true })
    await userEvent.click(third)
    expect(shown()).toHaveAttribute('src', 'c')
    expect(third).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('button', { name: 'Xem ảnh 1', hidden: true })).not.toHaveAttribute('aria-current')
  })

  it('✕, Esc and the backdrop close it; clicking the photo does not', async () => {
    const { onClose } = setup(0)
    await userEvent.click(shown())
    expect(onClose).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Đóng', hidden: true }))
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent(screen.getByRole('dialog', { hidden: true }), new Event('cancel', { cancelable: true }))
    expect(onClose).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByRole('dialog', { hidden: true }))
    expect(onClose).toHaveBeenCalledTimes(3)
  })

  it('a click on the white frame around the photo does not close it', () => {
    const { onClose } = setup(0)
    fireEvent.click(screen.getByTestId('lightbox-frame'))
    expect(onClose).not.toHaveBeenCalled()
  })

  it('locks body scroll while open and restores it on close', () => {
    document.body.style.overflow = 'scroll'
    const { rerender, onClose } = setup(0)
    expect(document.body.style.overflow).toBe('hidden')
    rerender(<Lightbox images={IMAGES} name="Mây" index={null} onClose={onClose} />)
    expect(document.body.style.overflow).toBe('scroll')
    expect(screen.getByRole('dialog', { hidden: true })).not.toHaveAttribute('open')
  })
})
