import { useQuery } from '@tanstack/react-query'
import { apiFetch } from './api'
import { queryKeys } from './queryKeys'
import { stayProblem } from './stay'
import type { Availability } from './types'

/**
 * Phòng còn trống những ngày này không, giá bao nhiêu? Chưa chọn ngày hoặc ngày không hợp lệ thì không hỏi server.
 * `movingBookingId`: khách đang đổi ngày đơn này, nên chính nó không bị tính là trùng ngày.
 */
export function useAvailability(roomId: number, checkIn: string, checkOut: string, movingBookingId?: number) {
  const moving = movingBookingId ? `&movingBookingId=${movingBookingId}` : ''
  return useQuery({
    queryKey: queryKeys.availability(roomId, checkIn, checkOut, movingBookingId),
    queryFn: () => apiFetch<Availability>(`/rooms/${roomId}/availability?checkIn=${checkIn}&checkOut=${checkOut}${moving}`),
    enabled: checkIn !== '' && !stayProblem(checkIn, checkOut),
  })
}
