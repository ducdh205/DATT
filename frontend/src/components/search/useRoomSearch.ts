import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import { apiFetch } from '../../lib/api'
import { queryKeys } from '../../lib/queryKeys'
import type { RoomSearchItem } from '../../lib/types'

const PAGE_SIZE = 30

/** Lấy lần lượt mỗi homestay một phòng, để các phòng cùng homestay không đứng cạnh nhau. */
function mixHomestays(rooms: RoomSearchItem[]): RoomSearchItem[] {
  const seen = new Map<number, number>() // id homestay → số phòng đã gặp
  const withTurn = rooms.map((room) => {
    const turn = seen.get(room.homestay.id) ?? 0
    seen.set(room.homestay.id, turn + 1)
    return { room, turn }
  })
  return withTurn.sort((a, b) => a.turn - b.turn).map((item) => item.room)
}

/** Tìm phòng, tải thêm từng trang khi bấm "Xem thêm". `sorted`: người dùng đã chọn xếp theo giá. */
export function useRoomSearch(query: string, sorted: boolean) {
  const search = useInfiniteQuery({
    queryKey: queryKeys.roomSearch(query),
    queryFn: ({ pageParam }) =>
      apiFetch<RoomSearchItem[]>(`/rooms/search?${query}${query ? '&' : ''}page=${pageParam}&limit=${PAGE_SIZE}`, { auth: false }),
    initialPageParam: 1,
    getNextPageParam: ({ meta }) => (meta && meta.page * meta.limit < meta.total ? meta.page + 1 : undefined),
    placeholderData: keepPreviousData, // giữ kết quả cũ (làm mờ) trong lúc tìm theo bộ lọc mới
  })
  const pages = search.data?.pages ?? []
  // Trộn riêng từng trang, để bấm "Xem thêm" không làm xáo trộn các phòng đang hiện.
  const rooms = pages.flatMap((page) => (sorted ? page.data : mixHomestays(page.data)))
  const total = pages[0]?.meta?.total ?? rooms.length
  const searching = search.isLoading || search.isPlaceholderData
  return { search, rooms, total, searching }
}
