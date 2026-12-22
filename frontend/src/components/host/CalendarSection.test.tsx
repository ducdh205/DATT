import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { json, mockApi, renderWithProviders } from '../../test/render'
import CalendarSection from './CalendarSection'

const TODAY = '2026-12-05'
const days = Array.from({ length: 14 }, (_, i) => `2026-12-${String(5 + i).padStart(2, '0')}`)
const room = (id: number, name: string, blocks: object[] = []) => ({ id, name, status: 'active', homestay: { id: 3, name: 'Mây Núi' }, bookings: [], blocks })
const block = { id: 40, from: '2026-12-07', to: '2026-12-09', reason: 'Sửa mái' }

function setup(rooms: object[], routes: object = {}) {
  localStorage.setItem('token', 'tok')
  const calls = mockApi({ 'GET /api/host/calendar': { days, rooms }, ...routes })
  renderWithProviders(<CalendarSection from={TODAY} today={TODAY} homestayId="" showFrom={() => {}} />)
  return calls
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T10:00:00+07:00`))
})
afterEach(() => vi.useRealTimers())

describe('CalendarSection: chặn ngày', () => {
  it('closes days of the chosen room and says so', async () => {
    const sent: unknown[] = []
    setup([room(1, 'Phòng A'), room(2, 'Phòng B')], {
      'POST /api/rooms/2/blocks': (_url: string, init: RequestInit) => {
        sent.push(JSON.parse(String(init.body)))
        return json(201, { data: { ...block, roomId: 2 } })
      },
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Chặn ngày' }))
    const dialog = screen.getByRole('dialog', { name: 'Chặn ngày' })
    await userEvent.selectOptions(within(dialog).getByLabelText('Phòng'), 'Phòng B')
    fireEvent.change(within(dialog).getByLabelText('Từ đêm'), { target: { value: '2026-12-07' } })
    fireEvent.change(within(dialog).getByLabelText('Đến hết đêm'), { target: { value: '2026-12-09' } })
    await userEvent.type(within(dialog).getByLabelText(/Lý do/), 'Sửa mái')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Chặn 3 đêm' }))
    expect(await screen.findByText('Đã chặn Phòng B, 07/12–09/12.')).toBeInTheDocument()
    expect(sent).toEqual([{ from: '2026-12-07', to: '2026-12-09', reason: 'Sửa mái' }])
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('keeps the form open and shows why the days could not be closed', async () => {
    setup([room(1, 'Phòng A')], {
      'POST /api/rooms/1/blocks': () => json(409, { error: { code: 'ROOM_HAS_BOOKINGS', message: 'Đơn HSAAAA01 đang giữ phòng' } }),
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Chặn ngày' }))
    await userEvent.click(screen.getByRole('button', { name: 'Chặn 1 đêm' }))
    expect(await screen.findByText('Đơn HSAAAA01 đang giữ phòng')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('a closed period is a bar on the calendar; a click opens the days again', async () => {
    let opened = false
    setup([room(1, 'Phòng A', [block])], {
      'DELETE /api/rooms/1/blocks/40': () => {
        opened = true
        return json(200, { data: { id: 40, deleted: true } })
      },
    })
    const bar = await screen.findByRole('button', { name: /Đã chặn 07\/12–09\/12 · Sửa mái/ })
    expect(bar.style.gridColumn).toBe('4 / span 3')
    await userEvent.click(bar)
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Mở lại' }))
    await waitFor(() => expect(opened).toBe(true))
    expect(await screen.findByText('Đã mở lại Phòng A, 07/12–09/12.')).toBeInTheDocument()
  })
})
