import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import SafeImage from './SafeImage'

describe('SafeImage', () => {
  it('shows the photo with its alt text', () => {
    render(<SafeImage src="https://images.unsplash.com/photo-1-a" alt="Nhà gỗ đồi thông" />)
    expect(screen.getByRole('img', { name: 'Nhà gỗ đồi thông' })).toHaveAttribute('src', 'https://images.unsplash.com/photo-1-a')
  })

  it('does not show the "no photo" icon while a photo loads', () => {
    const { container } = render(<SafeImage src="https://images.unsplash.com/photo-1-a" alt="Phòng" />)
    expect(container.querySelector('[data-fallback]')).toBeNull()
  })

  it('drops a broken photo and keeps the fallback background', () => {
    const { container } = render(<SafeImage src="https://images.unsplash.com/photo-404" alt="Phòng lỗi" />)
    fireEvent.error(screen.getByRole('img', { name: 'Phòng lỗi' }))
    expect(screen.queryByRole('img', { name: 'Phòng lỗi' })).toBeNull()
    expect(container.querySelector('[data-fallback]')).not.toBeNull()
  })

  it('renders only the fallback when there is no photo', () => {
    const { container } = render(<SafeImage src={null} alt="Chưa có ảnh" />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('[data-fallback]')).not.toBeNull()
  })

  it('shows a new photo again after the previous one failed', () => {
    const { rerender } = render(<SafeImage src="https://images.unsplash.com/photo-404" alt="Phòng" />)
    fireEvent.error(screen.getByRole('img', { name: 'Phòng' }))
    rerender(<SafeImage src="https://images.unsplash.com/photo-2-b" alt="Phòng" />)
    expect(screen.getByRole('img', { name: 'Phòng' })).toHaveAttribute('src', 'https://images.unsplash.com/photo-2-b')
  })
})
