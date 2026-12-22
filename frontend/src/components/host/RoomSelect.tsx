import { Select } from '../ui'
import { groupByHomestay } from './calendarRooms'

type Room = { id: number; name: string; homestay: { id: number; name: string } }
type Props = { rooms: Room[]; roomId: number; onChange: (roomId: number) => void }

/** Ô chọn phòng, các phòng gom theo homestay. */
export default function RoomSelect({ rooms, roomId, onChange }: Props) {
  return (
    <Select value={roomId} onChange={(event) => onChange(Number(event.target.value))}>
      {groupByHomestay(rooms).map((homestay) => (
        <optgroup key={homestay.id} label={homestay.name}>
          {homestay.rooms.map((room) => (
            <option key={room.id} value={room.id}>
              {room.name}
            </option>
          ))}
        </optgroup>
      ))}
    </Select>
  )
}
