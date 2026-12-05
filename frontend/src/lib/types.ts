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
export type HomestayReview = { id: number; rating: number; comment: string; createdAt: string; roomName: string; guestName: string }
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
  rooms?: Room[]
  rating?: number | null
  reviewCount?: number
}

export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'completed' | 'rejected'

export type Booking = {
  id: number
  code: string
  roomId: number
  guestId: number
  checkIn: string
  checkOut: string
  numGuests: number
  totalPrice: number
  status: BookingStatus
  note?: string | null
  statusReason?: string | null
  createdAt: string
  room?: { id: number; name: string; homestay?: HomestaySummary; coverImage?: string | null }
  guest?: { id: number; name: string; email: string }
}

export type Availability = { available: boolean; nights: number; totalPrice: number }

export type ApprovalType = 'late_cancellation' | 'homestay_publish'
export type ApprovalStatus = 'pending' | 'approved' | 'rejected'

export type ApprovalRequest = {
  id: number
  type: ApprovalType
  status: ApprovalStatus
  payload: { bookingId?: number; homestayId?: number; reason?: string }
  requestedBy: number
  homestayId?: number | null
  decisionReason?: string | null
  threadId?: string | null
  createdAt: string
  decidedAt?: string | null
  requester?: { id: number; name: string }
  homestay?: { id: number; name: string } | null
  booking?: { id: number; code: string; checkIn: string; checkOut: string; status: BookingStatus; room?: { id: number; name: string } } | null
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
