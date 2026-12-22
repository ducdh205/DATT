import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '../../lib/api'
import { queryKeys } from '../../lib/queryKeys'
import type { Booking } from '../../lib/types'

type BookingInput = { roomId: number; checkIn: string; checkOut: string; numGuests: number; note?: string }

/** Gửi đơn đặt phòng, rồi báo là lịch trống của phòng đã cũ. */
export function useBookRoom(roomId: number) {
  const queryClient = useQueryClient()
  const queryKey = queryKeys.allAvailability(roomId)
  return useMutation({
    mutationFn: (input: BookingInput) => apiFetch<Booking>('/bookings', { method: 'POST', json: input }),
    // Đặt được: chỉ đánh dấu là cũ ('none'), nếu tải lại ngay thì phòng vừa đặt sẽ hiện "Đã kín" trước mắt khách.
    onSuccess: () => queryClient.invalidateQueries({ queryKey, refetchType: 'none' }),
    // Không đặt được, có thể do người khác nhanh hơn: tải lại ngay để khách thấy.
    onError: () => queryClient.invalidateQueries({ queryKey }),
  })
}
