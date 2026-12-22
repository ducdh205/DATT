import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { json, mockApi, renderWithProviders } from '../../test/render'
import HostHomestayEditPage from './HostHomestayEditPage'

const homestay = {
  id: 3,
  hostId: 2,
  name: 'Mây Núi',
  province: 'Sa Pa',
  district: null,
  address: '37 Cầu Mây',
  description: 'Nhà gỗ',
  houseRules: 'Không hút thuốc',
  cancellationPolicy: 'strict',
  checkInTime: '15:00',
  checkOutTime: '11:00',
  status: 'rejected',
  rejectReason: 'Thiếu ảnh',
}

function Where() {
  const { pathname, search } = useLocation()
  return <p data-testid="where">{pathname + search}</p>
}

function render(path: string, routes: Record<string, unknown>) {
  localStorage.setItem('token', 'tok')
  mockApi({ 'GET /api/auth/me': { id: 2, name: 'Sơn', email: 'h@x.vn', role: 'host' }, ...routes })
  renderWithProviders(
    <Routes>
      <Route path="/host/homestays/new" element={<HostHomestayEditPage />} />
      <Route path="/host/homestays/:id" element={<HostHomestayEditPage />} />
      <Route path="*" element={<Where />} />
    </Routes>,
    path,
  )
}

describe('HostHomestayEditPage', () => {
  it('creates a homestay, then goes on to its first room', async () => {
    const sent: unknown[] = []
    render('/host/homestays/new', {
      'POST /api/homestays': (_path: string, init?: RequestInit) => {
        sent.push(JSON.parse(String(init?.body)))
        return json(201, { data: { ...homestay, id: 9, status: 'pending_review' } })
      },
    })
    await userEvent.type(await screen.findByLabelText('Tên homestay'), 'Nhà Gỗ Đồi Chè')
    await userEvent.selectOptions(screen.getByLabelText('Tỉnh / điểm đến'), 'Mộc Châu')
    await userEvent.type(screen.getByLabelText('Địa chỉ'), 'Bản Áng')
    await userEvent.type(screen.getByLabelText('Giới thiệu'), 'Nhà gỗ giữa đồi chè')
    await userEvent.type(screen.getByLabelText('Nội quy'), 'Không hút thuốc')
    await userEvent.click(screen.getByRole('button', { name: 'Tạo và gửi duyệt' }))
    expect(await screen.findByTestId('where')).toHaveTextContent('/host/rooms/new?homestayId=9')
    expect(sent).toEqual([
      {
        name: 'Nhà Gỗ Đồi Chè',
        province: 'Mộc Châu',
        district: null,
        address: 'Bản Áng',
        description: 'Nhà gỗ giữa đồi chè',
        houseRules: 'Không hút thuốc',
        cancellationPolicy: 'moderate',
        checkInTime: '14:00',
        checkOutTime: '12:00',
      },
    ])
  })

  it('a rejected homestay shows why, and saving sends it for review again', async () => {
    const calls: string[] = []
    let current: object = homestay
    render('/host/homestays/3', {
      'GET /api/host/homestays': () => json(200, { data: [current] }),
      'PATCH /api/homestays/3': (_path: string, init?: RequestInit) => {
        calls.push(`sửa ${JSON.parse(String(init?.body)).address}`)
        return json(200, { data: homestay })
      },
      'POST /api/homestays/3/resubmit': () => {
        calls.push('gửi duyệt lại')
        current = { ...homestay, status: 'pending_review', rejectReason: null }
        return json(200, { data: current })
      },
    })
    expect(await screen.findByText(/Thiếu ảnh/)).toBeInTheDocument()
    const address = screen.getByLabelText('Địa chỉ')
    expect(address).toHaveValue('37 Cầu Mây')
    await userEvent.clear(address)
    await userEvent.type(address, '40 Cầu Mây')
    await userEvent.click(screen.getByRole('button', { name: 'Lưu và gửi duyệt lại' }))
    expect(await screen.findByText(/Đã gửi duyệt lại/)).toBeInTheDocument()
    expect(calls).toEqual(['sửa 40 Cầu Mây', 'gửi duyệt lại'])
    await waitFor(() => expect(screen.queryByText(/Thiếu ảnh/)).not.toBeInTheDocument())
  })

  it('a published homestay is only saved', async () => {
    render('/host/homestays/3', {
      'GET /api/host/homestays': [{ ...homestay, status: 'published', rejectReason: null }],
      'PATCH /api/homestays/3': { ...homestay, status: 'published' },
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Lưu thay đổi' }))
    expect(await screen.findByText('Đã lưu thay đổi.')).toBeInTheDocument()
  })
})
