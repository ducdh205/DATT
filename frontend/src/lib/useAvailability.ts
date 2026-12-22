import { useQuery } from '@tanstack/react-query'
import { apiFetch } from './api'
import { queryKeys } from './queryKeys'
import { stayProblem } from './stay'
import type { Availability } from './types'

/** Phòng còn trống những ngày này không, giá bao nhiêu? Ngày không hợp lệ (hoặc enabled = false) thì không hỏi server. */
export function useAvailability(roomId: number, checkIn: string, checkOut: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.availability(roomId, checkIn, checkOut),
    queryFn: () => apiFetch<Availability>(`/rooms/${roomId}/availability?checkIn=${checkIn}&checkOut=${checkOut}`),
    enabled: enabled && !stayProblem(checkIn, checkOut),
  })
}
