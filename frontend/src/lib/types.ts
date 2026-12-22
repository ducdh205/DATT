export type Role = 'guest' | 'host' | 'admin'

export type User = {
  id: number
  name: string
  email: string
  role: Role
  phone?: string | null
}

export type Meta = { page: number; limit: number; total: number }

/** GET /homestays/:id/similar: a homestay in the same province, with its cheapest open room. */
export type SimilarHomestay = {
  id: number
  name: string
  province: string
  district: string | null
  coverImage: string | null
  minPrice: number
  rating: number | null
  reviewCount: number
}

/** GET /homestays/:id/reviews: one card. */
export type HomestayReview = { id: number; rating: number; comment: string; createdAt: string; roomName: string; guestName: string; hostReply?: string | null }

/** GET /host/reviews: đánh giá như chủ nhà thấy, có tên đầy đủ và mã đơn. */
export type HostReview = Omit<HomestayReview, 'hostReply'> & { hostReply: string | null; bookingCode: string; homestay: { id: number; name: string } }
export type StarDistribution = Record<'1' | '2' | '3' | '4' | '5', number>
/** GET /homestays/:id/reviews: the page meta also counts every review by star. */
export type ReviewsMeta = Meta & { distribution: StarDistribution }

export type AmenityCode =
  | 'wifi'
  | 'parking'
  | 'pool'
  | 'kitchen'
  | 'bbq'
  | 'mountain_view'
  | 'sea_view'
  | 'pet_friendly'
  | 'air_conditioning'
  | 'breakfast'
  | 'washing_machine'
  | 'balcony'

export type HomestaySummary = { id: number; name: string; province: string; district?: string | null }

export type RoomSearchItem = {
  id: number
  name: string
  roomType: string
  capacity: number
  pricePerNight: number
  weekendPrice?: number | null
  amenities: AmenityCode[]
  homestay: HomestaySummary
  nights?: number
  totalPrice?: number
  coverImage?: string | null
  rating?: number | null
  reviewCount?: number
}

export type Room = {
  id: number
  homestayId: number
  name: string
  roomType: string
  capacity: number
  pricePerNight: number
  weekendPrice?: number | null
  areaM2?: number | string | null
  description: string
  status: 'active' | 'inactive'
  amenities?: { code: AmenityCode; name: string }[] | AmenityCode[]
  images?: { id: number; url: string; sortOrder: number }[]
}

export type Homestay = {
  id: number
  hostId: number
  name: string
  province: string
  district?: string | null
  address: string
  description: string
  houseRules: string
  cancellationPolicy: 'flexible' | 'moderate' | 'strict'
  checkInTime?: string
  checkOutTime?: string
  status: string
  /** Set when an admin hid the homestay (shown to its host). */
  adminHiddenAt?: string | null
  adminHiddenReason?: string | null
  /** Vì sao admin từ chối đăng (chỉ có khi status là 'rejected', ở GET /host/homestays). */
  rejectReason?: string | null
  /** Lúc admin duyệt đăng (chỉ có ở GET /host/homestays). */
  approvedAt?: string | null
  rooms?: Room[]
  rating?: number | null
  reviewCount?: number
}

export type BookingStatus = 'pending' | 'confirmed' | 'checked_in' | 'cancelled' | 'completed' | 'rejected'

/** Ngày, số khách và giá mới khách xin đổi, đang chờ chủ nhà duyệt. */
export type DateChange = { checkIn: string; checkOut: string; numGuests: number; totalPrice: number }

export type Booking = {
  id: number
  code: string
  roomId: number
  /** null: đơn chủ nhà nhập cho khách gọi điện, khách không có tài khoản. */
  guestId: number | null
  checkIn: string
  checkOut: string
  numGuests: number
  totalPrice: number
  status: BookingStatus
  note?: string | null
  statusReason?: string | null
  /** When the host pressed "Đã nhận phòng" / "Đã trả phòng" (ISO). */
  checkedInAt?: string | null
  checkedOutAt?: string | null
  createdAt: string
  updatedAt?: string
  room?: { id: number; name: string; homestay?: HomestaySummary; coverImage?: string | null }
  guest?: { id: number | null; name: string; email?: string | null; phone?: string | null }
  /** Khách đã xin hủy muộn, đang chờ chủ nhà trả lời. */
  cancelRequested?: boolean
  dateChangeRequest?: DateChange | null
  /** Chủ nhà vừa từ chối yêu cầu hủy hoặc đổi ngày của khách (chỉ có ở GET /bookings/mine). */
  refusedRequest?: { type: ApprovalType; reason: string | null } | null
  /** Host desk warnings (overview only). */
  flags?: StayFlags
}

export type StayFlags = { lateArrival: boolean; overdueCheckout: boolean }

export type RoomImage = { id: number; url: string; sortOrder: number }

/** GET /host/overview */
export type HostOverview = {
  date: string
  arrivals: Booking[]
  inHouse: Booking[]
  departures: Booking[]
  pendingCount: number
  staleConfirmedCount: number
  /** Yêu cầu hủy, đổi ngày của khách chưa được trả lời. */
  waitingRequestCount: number
  freeTonight: number
  totalActiveRooms: number
}

export type CalendarBooking = { id: number; code: string; status: BookingStatus; checkIn: string; checkOut: string; guestName: string }

/** Những đêm chủ nhà không nhận khách, tính cả đêm đầu và đêm cuối. */
export type RoomBlock = { id: number; from: string; to: string; reason: string | null }

/** GET /host/calendar */
export type HostCalendar = {
  days: string[]
  rooms: {
    id: number
    name: string
    status: 'active' | 'inactive'
    homestay: { id: number; name: string }
    bookings: CalendarBooking[]
    blocks: RoomBlock[]
  }[]
}

/** Tổng của một nhóm đơn. upcomingRevenue: phần trong revenue của những đơn khách chưa nhận phòng. */
export type RevenueTotals = { revenue: number; upcomingRevenue: number; bookings: number }

/** GET /stats/host */
export type HostStats = RevenueTotals & {
  occupancyRate: number
  byMonth: (RevenueTotals & { month: string })[]
  byHomestay: (RevenueTotals & { id: number; name: string })[]
}

/** GET /host/rooms item; meta.summary carries the counts. */
export type HostRoom = Room & { homestay: { id: number; name: string }; coverImage: string | null }
export type RoomSummary = { total: number; active: number; inactive: number }

export type Availability = {
  available: boolean
  nights: number
  totalPrice: number
  /** Chủ nhà đã chặn những ngày này, không phải có người đặt. */
  closedByHost?: boolean
  /** Mã đơn của chính người đang xem, nếu đơn đó giữ những ngày này. */
  yourBookingCode?: string | null
}

export type ApprovalType = 'late_cancellation' | 'date_change' | 'homestay_publish'
export type ApprovalStatus = 'pending' | 'approved' | 'rejected'

/** Homestay đang xin đăng: đủ thông tin để admin xem trước khi duyệt. */
export type HomestayToReview = Pick<
  Homestay,
  'id' | 'name' | 'province' | 'district' | 'address' | 'description' | 'houseRules' | 'cancellationPolicy' | 'status'
> & {
  rooms: { id: number; name: string; capacity: number; pricePerNight: number; coverImage: string | null }[]
}

export type ApprovalRequest = {
  id: number
  type: ApprovalType
  status: ApprovalStatus
  payload: { bookingId?: number; homestayId?: number; reason?: string } & Partial<DateChange>
  requestedBy: number
  homestayId?: number | null
  decisionReason?: string | null
  threadId?: string | null
  createdAt: string
  decidedAt?: string | null
  requester?: { id: number; name: string; phone?: string | null }
  homestay?: { id: number; name: string } | HomestayToReview | null
  booking?: (DateChange & { id: number; code: string; status: BookingStatus; room?: { id: number; name: string } }) | null
}

export type ChatLog = {
  id: number
  threadId: string
  userId?: number | null
  role: string
  intent: string
  userMessage: string
  answer: string
  toolsCalled: string[]
  latencyMs: number
  firstTokenMs?: number | null
  tokensIn?: number | null
  tokensOut?: number | null
  cached: boolean
  feedback?: 1 | -1 | null
  createdAt: string
}

export type KnowledgeDocType = 'faq' | 'local_guide' | 'platform_policy'

export type KnowledgeDoc = {
  id: number
  title: string
  docType: KnowledgeDocType
  source: string
  content: string
  province?: string | null
  indexedAt?: string | null
  createdAt: string
  updatedAt: string
}

// ---- Admin (/api/admin/*) ----

export type UserStatus = 'active' | 'locked'

export type AdminUser = User & { status: UserStatus; lockedReason: string | null; lockedAt: string | null; resetRequestedAt?: string | null; createdAt: string }

export type AdminHomestayState = 'published' | 'pending_review' | 'rejected' | 'admin_hidden' | 'host_locked' | 'deleted'

export type AdminHomestay = {
  id: number
  name: string
  province: string
  host: { id: number; name: string; email: string; status: UserStatus }
  roomCount: number
  state: AdminHomestayState
  adminHiddenAt: string | null
  adminHiddenReason: string | null
  rating: number | null
  reviewCount: number
  createdAt: string
}

export type AdminBooking = Booking & {
  createdAt: string
  guest: { id: number | null; name: string; email: string | null; phone: string | null }
  room: { id: number; name: string; homestay: { id: number; name: string; host: { id: number; name: string; status: UserStatus } } }
}

export type AdminReview = {
  id: number
  rating: number
  comment: string
  createdAt: string
  hiddenAt: string | null
  hiddenReason: string | null
  guest: { id: number; name: string; email: string }
  homestay: { id: number; name: string }
  room: { id: number; name: string }
}

export type AdminStats = {
  users: { guests: number; hosts: number; admins: number; locked: number }
  publishedHomestays: number
  bookingsThisMonth: number
  /** Đơn nhận phòng trong tháng: khách đã đến ở; đã xác nhận chưa tới ngày; quá ngày mà chủ nhà chưa chốt. */
  revenueThisMonth: { stayed: number; upcoming: number; unclosed: number }
  bookingsByDay: { date: string; count: number }[]
  pendingApprovals: number
}
