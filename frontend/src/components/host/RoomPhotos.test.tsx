import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { json, mockApi, renderWithProviders } from '../../test/render'
import RoomPhotos from './RoomPhotos'

const images = [
  { id: 11, url: '/uploads/rooms/5/a.png', sortOrder: 0 },
  { id: 12, url: '/uploads/rooms/5/b.png', sortOrder: 1 },
  { id: 13, url: 'https://images.unsplash.com/c', sortOrder: 2 },
]

function setup() {
  localStorage.setItem('token', 'tok')
  return mockApi({
    'GET /api/auth/me': { id: 2, name: 'Sơn', email: 'h@x.vn', role: 'host' },
    'PUT /api/rooms/5/images/order': () => json(200, { data: images }),
    'POST /api/rooms/5/images': () => json(201, { data: images }),
    'DELETE /api/rooms/5/images/12': () => json(200, { data: images }),
  })
}
const call = (spy: ReturnType<typeof setup>, method: string, end: string) =>
  spy.mock.calls.find(([u, i]) => String(u).endsWith(end) && i?.method === method)

describe('RoomPhotos', () => {
  it('marks the first photo as the cover and counts photos', () => {
    setup()
    renderWithProviders(<RoomPhotos roomId={5} images={images} />)
    expect(screen.getByText('Ảnh bìa')).toBeInTheDocument()
    expect(screen.getByText('3/20 ảnh')).toBeInTheDocument()
    expect(screen.getAllByRole('img')[0]).toHaveAttribute('src', '/uploads/rooms/5/a.png')
  })

  it('moving the first photo right sends the full new order', async () => {
    const spy = setup()
    renderWithProviders(<RoomPhotos roomId={5} images={images} />)
    await userEvent.click(screen.getAllByRole('button', { name: 'Dời sang phải' })[0])
    expect(JSON.parse(String(call(spy, 'PUT', '/rooms/5/images/order')?.[1]?.body))).toEqual({ imageIds: [12, 11, 13] })
  })

  it('"Đặt làm ảnh bìa" moves a photo to the front', async () => {
    const spy = setup()
    renderWithProviders(<RoomPhotos roomId={5} images={images} />)
    await userEvent.click(screen.getAllByRole('button', { name: 'Đặt làm ảnh bìa' })[1])
    expect(JSON.parse(String(call(spy, 'PUT', '/rooms/5/images/order')?.[1]?.body))).toEqual({ imageIds: [13, 11, 12] })
  })

  it('uploads the chosen files as FormData under "files"', async () => {
    const spy = setup()
    renderWithProviders(<RoomPhotos roomId={5} images={images} />)
    const a = new File(['a'], 'a.png', { type: 'image/png' })
    const b = new File(['b'], 'b.jpg', { type: 'image/jpeg' })
    await userEvent.upload(screen.getByLabelText('Tải ảnh lên'), [a, b])
    const body = call(spy, 'POST', '/rooms/5/images')?.[1]?.body as FormData
    expect(body).toBeInstanceOf(FormData)
    expect(body.getAll('files')).toHaveLength(2)
  })

  it('leaves out a photo that is too big or not a photo, and uploads the others', async () => {
    const spy = setup()
    renderWithProviders(<RoomPhotos roomId={5} images={images} />)
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' })
    const files = [big, new File(['a'], 'a.png', { type: 'image/png' }), new File(['p'], 'gia.pdf', { type: 'application/pdf' })]
    fireEvent.change(screen.getByLabelText('Tải ảnh lên'), { target: { files } })
    expect(await screen.findByText('Không tải lên: big.png (lớn hơn 5 MB), gia.pdf (không phải JPG, PNG hay WebP).')).toBeInTheDocument()
    const body = call(spy, 'POST', '/rooms/5/images')?.[1]?.body as FormData
    expect((body.getAll('files') as File[]).map((file) => file.name)).toEqual(['a.png'])
  })

  it('sends many photos 10 at a time, and only as many as the room still has space for', async () => {
    const spy = setup()
    renderWithProviders(<RoomPhotos roomId={5} images={images} />)
    const files = Array.from({ length: 18 }, (_, i) => new File(['x'], `${i}.png`, { type: 'image/png' }))
    fireEvent.change(screen.getByLabelText('Tải ảnh lên'), { target: { files } })
    expect(await screen.findByText('Không tải lên: 17.png (phòng đã đủ 20 ảnh).')).toBeInTheDocument()
    const sizes = () => spy.mock.calls.filter(([, i]) => i?.method === 'POST').map(([, i]) => (i!.body as FormData).getAll('files').length)
    await waitFor(() => expect(sizes()).toEqual([10, 7]))
  })

  it('refuses a file over 5 MB without uploading', async () => {
    const spy = setup()
    renderWithProviders(<RoomPhotos roomId={5} images={images} />)
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText('Tải ảnh lên'), { target: { files: [big] } })
    expect(await screen.findByText('Không tải lên: big.png (lớn hơn 5 MB).')).toBeInTheDocument()
    expect(call(spy, 'POST', '/rooms/5/images')).toBeUndefined()
  })

  it('deletes a photo after confirming', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const spy = setup()
    renderWithProviders(<RoomPhotos roomId={5} images={images} />)
    await userEvent.click(screen.getAllByRole('button', { name: 'Xóa ảnh' })[1])
    expect(call(spy, 'DELETE', '/rooms/5/images/12')).toBeDefined()
  })

  it('disables upload at 20 photos', () => {
    setup()
    const many = Array.from({ length: 20 }, (_, i) => ({ id: 100 + i, url: `/u/${i}.png`, sortOrder: i }))
    renderWithProviders(<RoomPhotos roomId={5} images={many} />)
    expect(screen.getByLabelText('Tải ảnh lên')).toBeDisabled()
  })
})
