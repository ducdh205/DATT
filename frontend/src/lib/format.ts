import type { AmenityCode, BookingStatus, KnowledgeDocType, Room } from './types'

/** A room's amenities arrive either as codes or as `{ code, name }` objects; this always gives the codes. */
export function roomAmenityCodes(room?: Room): AmenityCode[] {
  return (room?.amenities ?? []).map((a) => (typeof a === 'string' ? a : a.code))
}

export function formatVnd(n: number | string | null | undefined): string {
  const v = Math.round(Number(n ?? 0))
  return `${v.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`
}

/** Average rating with one decimal and a Vietnamese decimal comma: 4.5 → "4,5". */
export function formatRating(r: number): string {
  return (Math.round(r * 10) / 10).toFixed(1).replace('.', ',')
}

/** The average rating once there are reviews; null means "no reviews yet" (shown as "Mới"). */
export function reviewedRating(x: { rating?: number | null; reviewCount?: number }): number | null {
  return x.rating != null && (x.reviewCount ?? 0) > 0 ? x.rating : null
}

/** A rating in words for the reviews summary: 4.5+ "Tuyệt vời", 4+ "Rất tốt", 3.5+ "Tốt", else "Khá". */
export function ratingLabel(r: number): string {
  if (r >= 4.5) return 'Tuyệt vời'
  if (r >= 4) return 'Rất tốt'
  if (r >= 3.5) return 'Tốt'
  return 'Khá'
}

/** 'YYYY-MM-DD' or an ISO datetime → 'dd/mm/yyyy' (the date part as written, no timezone shift). */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

/** 'YYYY-MM-DD' → 'dd/mm'. */
export function formatDayMonth(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
}

/** Khoảng ngày tính cả hai đầu: "24/12–26/12", một ngày thì chỉ "24/12". */
export function formatPeriod({ from, to }: { from: string; to: string }): string {
  return from === to ? formatDayMonth(from) : `${formatDayMonth(from)}–${formatDayMonth(to)}`
}

/** Kỳ ở, kèm năm: "20/12 → 22/12/2026". Qua năm mới thì ghi năm ở cả hai ngày. */
export function formatStay(checkIn: string, checkOut: string): string {
  const sameYear = checkIn.slice(0, 4) === checkOut.slice(0, 4)
  return `${sameYear ? formatDayMonth(checkIn) : formatDate(checkIn)} → ${formatDate(checkOut)}`
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' })
}

/** ISO datetime → Vietnam clock time and day: '14:30 05/12'. */
export function formatTime(iso: string): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', hour12: false })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value]),
  )
  return `${p.hour}:${p.minute} ${p.day}/${p.month}`
}

/** Today in Vietnam as 'YYYY-MM-DD'. */
export function todayVn(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function nightsBetween(checkIn: string, checkOut: string): number {
  return Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86_400_000)
}

export const PROVINCES = ['Đà Lạt', 'Sa Pa', 'Hội An', 'Hà Giang', 'Phú Quốc', 'Ninh Bình', 'Mộc Châu', 'Vũng Tàu'] as const

export const AMENITY_LABELS: Record<AmenityCode, string> = {
  wifi: 'Wi-Fi',
  parking: 'Chỗ đậu xe',
  pool: 'Hồ bơi',
  kitchen: 'Bếp',
  bbq: 'Khu BBQ',
  mountain_view: 'View núi',
  sea_view: 'View biển',
  pet_friendly: 'Cho phép thú cưng',
  air_conditioning: 'Điều hòa',
  breakfast: 'Bữa sáng',
  washing_machine: 'Máy giặt',
  balcony: 'Ban công',
}

export const STATUS_LABELS: Record<BookingStatus, string> = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  checked_in: 'Đang ở',
  cancelled: 'Đã hủy',
  completed: 'Đã hoàn thành',
  rejected: 'Bị từ chối',
}

export const STATUS_TONES: Record<BookingStatus, 'amber' | 'emerald' | 'slate' | 'sky' | 'rose' | 'navy'> = {
  pending: 'amber',
  confirmed: 'emerald',
  checked_in: 'sky',
  cancelled: 'slate',
  completed: 'navy',
  rejected: 'rose',
}

export const POLICY_LABELS: Record<string, string> = {
  flexible: 'Linh hoạt — hủy miễn phí trước 1 ngày',
  moderate: 'Vừa phải — hủy miễn phí trước 5 ngày',
  strict: 'Nghiêm ngặt — hủy miễn phí trước 14 ngày',
}

export const DOC_TYPE_LABELS: Record<KnowledgeDocType, string> = {
  faq: 'Câu hỏi thường gặp',
  local_guide: 'Cẩm nang du lịch',
  platform_policy: 'Chính sách nền tảng',
}

/** Room types a host can pick, shown in Vietnamese (the stored code stays English). */
export const ROOM_TYPE_LABELS: Record<string, string> = {
  single: 'Phòng đơn',
  double: 'Phòng đôi',
  twin: 'Hai giường đơn',
  triple: 'Phòng ba người',
  family: 'Phòng gia đình',
  dorm: 'Phòng tập thể',
  bungalow: 'Bungalow',
  villa: 'Nguyên căn / villa',
}

export const roomTypeLabel = (t: string) => ROOM_TYPE_LABELS[t] ?? t
