import type { Amenity, CancellationPolicy, Homestay, KnowledgeDoc, Room, RoomAmenity } from '@prisma/client';
import { prisma } from '../config/prisma';
import type { DocType, SourceDoc } from '../models/source-doc.model';
import { FREE_CANCELLATION_DAYS } from '../utils/cancellation';
import { PUBLIC_HOMESTAY_WHERE, VISIBLE_REVIEW_WHERE } from '../utils/visibility';

/**
 * Biến dữ liệu trong MySQL thành các "tài liệu" dạng chữ để ai-service đưa vào kho tìm kiếm.
 * Mỗi homestay có: giới thiệu, nội quy, chính sách hủy, đánh giá (nếu có) và một tài liệu cho mỗi phòng.
 */

type RoomForDocs = Room & { amenities: (RoomAmenity & { amenity: Amenity })[] };
type ReviewForDocs = { rating: number; comment: string; createdAt: Date };
export type HomestayForDocs = Homestay & { rooms: RoomForDocs[]; reviews: ReviewForDocs[] };

const POLICY_LABEL: Record<CancellationPolicy, string> = {
  flexible: 'Linh hoạt (flexible)',
  moderate: 'Vừa phải (moderate)',
  strict: 'Nghiêm ngặt (strict)',
};

const formatVnd = (amount: number) => `${amount.toLocaleString('vi-VN')}đ`;

/** Nối các đoạn văn, cách nhau một dòng trống, bỏ đoạn rỗng. */
const joinParagraphs = (parts: string[]) => parts.filter(Boolean).join('\n\n');

// ----- Nội dung từng loại tài liệu -----

function overviewText(homestay: Homestay, rooms: RoomForDocs[]): string {
  const location = [homestay.address, homestay.district, homestay.province].filter(Boolean).join(', ');
  const roomList = rooms.map((room) => `${room.name} (${room.roomType}, tối đa ${room.capacity} khách)`).join('; ');
  return joinParagraphs([
    `# ${homestay.name}`,
    `Địa chỉ: ${location}.`,
    homestay.description,
    `Nhận phòng từ ${homestay.checkInTime}, trả phòng trước ${homestay.checkOutTime}.`,
    roomList && `Các loại phòng: ${roomList}.`,
  ]);
}

function policyText(homestay: Homestay): string {
  const days = FREE_CANCELLATION_DAYS[homestay.cancellationPolicy];
  return [
    `Chính sách hủy của ${homestay.name}: ${POLICY_LABEL[homestay.cancellationPolicy]}.`,
    `Khách được hủy miễn phí nếu hủy trước ít nhất ${days} ngày so với ngày nhận phòng (tính từ 0 giờ ngày nhận phòng, giờ Việt Nam).`,
    `Đơn đang chờ xác nhận có thể hủy ngay bất cứ lúc nào.`,
    `Sau thời hạn ${days} ngày, yêu cầu hủy đơn đã xác nhận sẽ được gửi cho chủ nhà duyệt; đơn giữ nguyên cho tới khi chủ nhà quyết định.`,
    `Giờ nhận phòng: ${homestay.checkInTime}. Giờ trả phòng: ${homestay.checkOutTime}.`,
  ].join('\n');
}

function reviewsText(homestay: HomestayForDocs): string {
  const { reviews } = homestay;
  const average = reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length;
  return [
    `# Đánh giá của khách về ${homestay.name}`,
    `Điểm trung bình ${average.toFixed(1)}/5 từ ${reviews.length} đánh giá.`,
    ...reviews.map((review) => `- ${review.rating}/5: ${review.comment}`),
  ].join('\n');
}

function roomText(room: RoomForDocs, homestay: Homestay): string {
  const amenities = room.amenities.map((item) => item.amenity.name).join(', ');
  let size = `Loại phòng: ${room.roomType}. Sức chứa tối đa ${room.capacity} khách.`;
  if (room.areaM2) size += ` Diện tích ${room.areaM2} m².`;
  let price = `Giá tham khảo: ${formatVnd(room.pricePerNight)}/đêm`;
  if (room.weekendPrice !== null) price += `, tối thứ Sáu và thứ Bảy ${formatVnd(room.weekendPrice)}/đêm`;

  return joinParagraphs([
    `# ${room.name} tại ${homestay.name} (${homestay.province})`,
    size,
    `${price}.`,
    amenities && `Tiện ích: ${amenities}.`,
    room.description,
  ]);
}

// ----- Ghép thành tài liệu -----

export function buildHomestayDocs(homestay: HomestayForDocs): SourceDoc[] {
  const { id, name, province, updatedAt } = homestay;
  const rooms = homestay.rooms.filter((room) => room.deletedAt === null);

  const homestayDoc = (part: string, docType: DocType, title: string, content: string, date = updatedAt): SourceDoc => ({
    docId: `homestay:${id}:${part}`,
    docType,
    title,
    content,
    metadata: { province, homestayId: id, source: 'homestay', updatedAt: date.toISOString() },
  });

  const docs = [
    homestayDoc('overview', 'homestay_overview', `${name} – ${province}`, overviewText(homestay, rooms)),
    homestayDoc('rules', 'house_rules', `Nội quy ${name}`, `# Nội quy ${name}\n\n${homestay.houseRules}`),
    homestayDoc('policy', 'cancellation_policy', `Chính sách hủy ${name}`, policyText(homestay)),
  ];

  if (homestay.reviews.length > 0) {
    const times = homestay.reviews.map((review) => review.createdAt.getTime());
    const latest = new Date(Math.max(updatedAt.getTime(), ...times));
    docs.push(homestayDoc('reviews', 'reviews', `Đánh giá của khách về ${name}`, reviewsText(homestay), latest));
  }

  for (const room of rooms) {
    docs.push({
      docId: `room:${room.id}`,
      docType: 'room',
      title: `${room.name} – ${name}`,
      content: roomText(room, homestay),
      metadata: {
        province,
        homestayId: id,
        source: 'homestay',
        roomId: room.id,
        updatedAt: room.updatedAt.toISOString(),
      },
    });
  }
  return docs;
}

export function buildKnowledgeDoc(doc: KnowledgeDoc): SourceDoc {
  const metadata: SourceDoc['metadata'] = { updatedAt: doc.updatedAt.toISOString(), source: doc.source };
  if (doc.province) metadata.province = doc.province;
  return {
    docId: `kb:${doc.id}`,
    docType: doc.docType as DocType,
    title: doc.title,
    content: doc.content,
    metadata,
  };
}

// ----- Đọc dữ liệu từ MySQL -----

/** Các homestay đang công khai kèm phòng và đánh giá. Không truyền ids thì lấy tất cả. */
async function loadHomestays(ids?: number[]): Promise<HomestayForDocs[]> {
  const homestays = await prisma.homestay.findMany({
    where: { ...PUBLIC_HOMESTAY_WHERE, id: { in: ids } },
    include: { rooms: { include: { amenities: { include: { amenity: true } } }, orderBy: { id: 'asc' } } },
    orderBy: { id: 'asc' },
  });
  const homestaysWithReviews = new Map<number, HomestayForDocs>();
  for (const homestay of homestays) homestaysWithReviews.set(homestay.id, { ...homestay, reviews: [] });

  // Đánh giá gắn với đơn, đơn gắn với phòng, phòng gắn với homestay.
  const reviews = await prisma.review.findMany({
    where: { ...VISIBLE_REVIEW_WHERE, booking: { room: { homestayId: { in: homestays.map((h) => h.id) } } } },
    select: {
      rating: true,
      comment: true,
      createdAt: true,
      booking: { select: { room: { select: { homestayId: true } } } },
    },
    orderBy: { createdAt: 'asc' },
  });
  for (const { rating, comment, createdAt, booking } of reviews) {
    homestaysWithReviews.get(booking.room.homestayId)?.reviews.push({ rating, comment, createdAt });
  }
  return [...homestaysWithReviews.values()];
}

/** Lấy số trong mã tài liệu: idsOf('kb', ['kb:3', 'room:5']) → [3]. */
function idsOf(prefix: 'homestay' | 'room' | 'kb', docIds: string[]): number[] {
  const pattern = new RegExp(`^${prefix}:(\\d+)(:|$)`);
  const ids: number[] = [];
  for (const docId of docIds) {
    const match = pattern.exec(docId);
    if (match) ids.push(Number(match[1]));
  }
  return ids;
}

/** Tạo đúng các tài liệu được yêu cầu. Mã không tồn tại thì bỏ qua. */
async function docsByIds(docIds: string[]): Promise<SourceDoc[]> {
  // Tài liệu của phòng được tạo cùng homestay, nên phải tìm homestay của các phòng đó.
  const rooms = await prisma.room.findMany({
    where: { id: { in: idsOf('room', docIds) } },
    select: { homestayId: true },
  });
  const homestayIds = [...idsOf('homestay', docIds), ...rooms.map((room) => room.homestayId)];
  const [homestays, knowledgeDocs] = await Promise.all([
    loadHomestays(homestayIds),
    prisma.knowledgeDoc.findMany({ where: { id: { in: idsOf('kb', docIds) } } }),
  ]);
  const docs = [...homestays.flatMap(buildHomestayDocs), ...knowledgeDocs.map(buildKnowledgeDoc)];
  return docs.filter((doc) => docIds.includes(doc.docId));
}

/**
 * API /internal/docs cho ai-service:
 * - có homestayId: mọi tài liệu của homestay đó (rỗng nếu đang ẩn, để ai-service xóa khỏi kho tìm kiếm);
 * - có docIds: đúng các tài liệu đó;
 * - không có gì: tất cả.
 */
export async function fetchSourceDocs(options: { homestayId?: number; docIds?: string[] }): Promise<SourceDoc[]> {
  if (options.homestayId !== undefined) {
    const homestays = await loadHomestays([options.homestayId]);
    return homestays.flatMap(buildHomestayDocs);
  }
  if (options.docIds) return docsByIds(options.docIds);

  const [homestays, knowledgeDocs] = await Promise.all([
    loadHomestays(),
    prisma.knowledgeDoc.findMany({ orderBy: { id: 'asc' } }),
  ]);
  return [...homestays.flatMap(buildHomestayDocs), ...knowledgeDocs.map(buildKnowledgeDoc)];
}
