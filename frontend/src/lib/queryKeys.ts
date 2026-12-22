/**
 * Tên của mọi dữ liệu mà react-query lưu trong bộ nhớ, gom về một chỗ để không gõ sai.
 *
 * Tên là một mảng. invalidateQueries({ queryKey: ['host'] }) làm mới MỌI dữ liệu có tên bắt đầu bằng 'host',
 * nên các khóa `all...` dưới đây dùng để làm mới cả nhóm.
 */
export const queryKeys = {
  // Phòng và homestay
  homestay: (id: string | undefined) => ['homestay', id],
  similarHomestays: (homestayId: number) => ['homestay-similar', homestayId],
  homestayReviews: (homestayId: number) => ['homestay-reviews', homestayId],
  roomSearch: (query: string) => ['rooms', 'search', query],
  featuredRooms: (province: string) => ['rooms', 'featured', province],
  allAvailability: (roomId: number) => ['availability', roomId],
  availability: (roomId: number, checkIn: string, checkOut: string, movingBookingId?: number) => ['availability', roomId, checkIn, checkOut, movingBookingId],

  // Khách
  myBookings: ['bookings', 'mine'],

  // Chủ nhà
  allHost: ['host'],
  hostHomestays: ['host', 'homestays'],
  hostOverview: (homestayId: string) => ['host', 'overview', homestayId],
  hostCalendar: (from: string, homestayId: string) => ['host', 'calendar', from, homestayId],
  hostRooms: (query: string) => ['host', 'rooms', query],
  hostRoom: (roomId: number | null) => ['host', 'room', roomId],
  hostBookings: ['host', 'bookings'],
  hostStats: (from: string, to: string, homestayId: string) => ['host', 'stats', from, to, homestayId],
  hostPendingCount: ['host', 'pending-count'],

  // Yêu cầu chờ duyệt (chủ nhà và admin)
  allApprovals: ['approvals'],
  approvals: (status: string) => ['approvals', status],
  approvalsWaiting: ['approvals', 'waiting'],

  // Admin
  allAdmin: ['admin'],
  adminStats: ['admin', 'stats'],
  allAdminList: (path: string) => ['admin', path],
  adminList: (path: string, query: string) => ['admin', path, query],
  adminCount: (resource: string, query: string) => ['admin', resource, 'count', query],
}
