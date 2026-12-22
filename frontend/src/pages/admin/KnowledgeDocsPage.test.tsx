import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { json, mockApi, renderWithProviders } from '../../test/render'
import KnowledgeDocsPage from './KnowledgeDocsPage'

const doc = {
  id: 7,
  title: 'Chính sách hủy',
  docType: 'platform_policy',
  source: 'admin',
  content: '# Chính sách hủy\n- Hủy miễn phí trước **5 ngày**',
  province: null,
  updatedAt: '2026-12-01T03:00:00.000Z',
  indexedAt: null,
}

describe('KnowledgeDocsPage', () => {
  it('asks before throwing away an edited document', async () => {
    mockApi({ 'GET /api/knowledge-docs': () => json(200, { data: [doc], meta: { page: 1, limit: 20, total: 1 } }) })
    renderWithProviders(<KnowledgeDocsPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Sửa' }))
    expect(screen.getByRole('button', { name: '+ Thêm tài liệu' })).toBeDisabled()
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await userEvent.type(screen.getByLabelText('Tiêu đề'), ' mới')
    await userEvent.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(screen.getByLabelText('Tiêu đề')).toHaveValue('Chính sách hủy mới')
    ask.mockReturnValue(true)
    await userEvent.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(screen.queryByLabelText('Tiêu đề')).not.toBeInTheDocument()
    ask.mockRestore()
  })

  it('pages through docs, searches by text and shows a plain-text preview', async () => {
    const paths: string[] = []
    mockApi({
      'GET /api/knowledge-docs': (path: string) => {
        paths.push(path)
        return json(200, { data: [doc], meta: { page: 1, limit: 20, total: 45 } })
      },
    })
    renderWithProviders(<KnowledgeDocsPage />)
    expect(await screen.findByText('Hủy miễn phí trước 5 ngày')).toBeInTheDocument()
    expect(screen.getByText('45').parentElement).toHaveTextContent('45 tài liệu')
    expect(paths[0]).toContain('limit=20')

    await userEvent.click(screen.getByRole('button', { name: 'Sau ›' }))
    await waitFor(() => expect(paths.some((p) => p.includes('page=2'))).toBe(true))
    await userEvent.type(screen.getByLabelText('Tìm tài liệu'), 'hủy')
    await waitFor(() => expect(paths[paths.length - 1]).toMatch(/page=1.*q=h%E1%BB%A7y/))
  })
})
