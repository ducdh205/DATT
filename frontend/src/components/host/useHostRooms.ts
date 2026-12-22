import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { apiFetch, errorMessage } from '../../lib/api'
import { queryKeys } from '../../lib/queryKeys'
import type { HostRoom, RoomSummary } from '../../lib/types'

/** Danh sách phòng của chủ nhà theo bộ lọc, kèm hai thao tác: mở/tạm ngưng và xóa. */
export function useHostRooms(query: string) {
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)

  const list = useQuery({
    queryKey: queryKeys.hostRooms(query),
    queryFn: () => apiFetch<HostRoom[]>(`/host/rooms?${query}`),
    placeholderData: (previous) => previous, // giữ danh sách cũ trên màn hình trong lúc tải
  })
  const summary = (list.data?.meta as { summary?: RoomSummary } | undefined)?.summary

  const afterChange = {
    onSuccess: () => {
      setError(null)
      return queryClient.invalidateQueries({ queryKey: queryKeys.allHost })
    },
    onError: (problem: unknown) => setError(errorMessage(problem)),
  }
  const toggle = useMutation({
    mutationFn: (room: HostRoom) =>
      apiFetch(`/rooms/${room.id}`, { method: 'PATCH', json: { status: room.status === 'active' ? 'inactive' : 'active' } }),
    ...afterChange,
  })
  const remove = useMutation({
    mutationFn: (room: HostRoom) => apiFetch(`/rooms/${room.id}`, { method: 'DELETE' }),
    ...afterChange,
  })

  return { list, summary, error, toggle, remove, busy: toggle.isPending || remove.isPending }
}
