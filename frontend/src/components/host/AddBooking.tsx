import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { apiFetch } from '../../lib/api'
import { queryKeys } from '../../lib/queryKeys'
import type { HostRoom } from '../../lib/types'
import { Dialog } from '../admin/Dialog'
import { Button, QueryStatus } from '../ui'
import AddBookingForm from './AddBookingForm'

type Props = { homestayId: string; onDone: (message: string) => void }

/** Nút "Thêm đơn": nhập đơn của khách gọi điện hoặc nhắn tin. Chỉ chọn được phòng đang nhận khách. */
export default function AddBooking({ homestayId, onDone }: Props) {
  const [open, setOpen] = useState(false)
  const query = `status=active${homestayId ? `&homestayId=${homestayId}` : ''}`
  const rooms = useQuery({
    queryKey: queryKeys.hostRooms(query),
    queryFn: () => apiFetch<HostRoom[]>(`/host/rooms?${query}`),
    enabled: open,
  })
  const openRooms = rooms.data?.data
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>Thêm đơn</Button>
      {open && (
        <Dialog title="Thêm đơn khách gọi điện" onClose={close}>
          <QueryStatus query={rooms} />
          {openRooms?.length === 0 && <p className="text-sm text-muted">Chưa có phòng nào đang nhận khách.</p>}
          {openRooms && openRooms.length > 0 && (
            <AddBookingForm
              rooms={openRooms}
              onClose={close}
              onSaved={(message) => {
                close()
                onDone(message)
              }}
            />
          )}
        </Dialog>
      )}
    </>
  )
}
