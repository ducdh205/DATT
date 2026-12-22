import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import ChatMarkdown from './ChatMarkdown'

const md = (text: string) =>
  render(
    <MemoryRouter>
      <ChatMarkdown>{text}</ChatMarkdown>
    </MemoryRouter>,
  )

describe('ChatMarkdown', () => {
  it('renders a GFM table as a real table, not pipes', () => {
    md('| Phòng | Giá |\n| --- | --- |\n| Đồi Thông | 900.000đ |\n| Hồ Xuân Hương | 1.200.000đ |')
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getAllByRole('columnheader').map((th) => th.textContent)).toEqual(['Phòng', 'Giá'])
    expect(screen.getAllByRole('row')).toHaveLength(3)
    expect(screen.queryByText(/\|/)).not.toBeInTheDocument()
  })

  it('shows [n] citations of listed sources as small badges, leaves other brackets alone', () => {
    render(
      <MemoryRouter>
        <ChatMarkdown sources={1}>{'Hoàn 100% [1], xem mục [2].'}</ChatMarkdown>
      </MemoryRouter>,
    )
    expect(screen.getByTitle('Nguồn [1]')).toHaveTextContent('1')
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText(/xem mục \[2\]/)).toBeInTheDocument()
  })

  it('keeps in-app links inside the app and opens others in a new tab', () => {
    md('[Xem phòng](/homestays/3) · [Bản đồ](https://maps.example.com)')
    expect(screen.getByRole('link', { name: 'Xem phòng' })).toHaveAttribute('href', '/homestays/3')
    expect(screen.getByRole('link', { name: 'Bản đồ' })).toHaveAttribute('target', '_blank')
  })
})
