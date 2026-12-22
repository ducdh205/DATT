import type { HostCalendar } from '../../lib/types'

export type CalendarRoom = HostCalendar['rooms'][number]
type RoomOfHomestay = { homestay: { id: number; name: string } }
export type HomestayGroup<Room> = { id: number; name: string; rooms: Room[] }

/** Gom phòng theo homestay, giữ thứ tự API trả về. */
export function groupByHomestay<Room extends RoomOfHomestay>(rooms: Room[]): HomestayGroup<Room>[] {
  const groups = new Map<number, HomestayGroup<Room>>()
  for (const room of rooms) {
    if (!groups.has(room.homestay.id)) groups.set(room.homestay.id, { ...room.homestay, rooms: [] })
    groups.get(room.homestay.id)!.rooms.push(room)
  }
  return [...groups.values()]
}

/** Đêm `day` phòng có khách. */
const isTaken = (room: CalendarRoom, day: string) => room.bookings.some((booking) => booking.checkIn <= day && day < booking.checkOut)

/** Đêm `day` chủ nhà không nhận khách. */
const isBlocked = (room: CalendarRoom, day: string) => room.blocks.some((block) => block.from <= day && day <= block.to)

export const takenOn = (rooms: CalendarRoom[], day: string) => rooms.filter((room) => isTaken(room, day)).length

/** Phần trăm số đêm đang nhận khách mà đã có khách, 0–100. Không tính phòng tạm ngưng và những đêm bị chặn. */
export function occupancy({ days, rooms }: HostCalendar): number {
  const openRooms = rooms.filter((room) => room.status === 'active')
  let openNights = 0
  let takenNights = 0
  for (const room of openRooms) {
    for (const day of days) {
      if (isBlocked(room, day)) continue
      openNights++
      if (isTaken(room, day)) takenNights++
    }
  }
  return openNights === 0 ? 0 : Math.round((takenNights / openNights) * 100)
}
