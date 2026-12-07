import type { Amenity, CancellationPolicy, Homestay, KnowledgeDoc, Room, RoomAmenity } from '@prisma/client';
import { prisma } from '../config/prisma';
import type { DocType, SourceDoc } from '../models/source-doc.model';
import { FREE_CANCELLATION_DAYS } from '../utils/cancellation';
import { PUBLIC_HOMESTAY_WHERE, VISIBLE_REVIEW_WHERE } from '../utils/visibility';

export type HomestayForDocs = Homestay & {
  rooms: (Room & { amenities: (RoomAmenity & { amenity: Amenity })[] })[];
  reviews: { rating: number; comment: string; createdAt: Date }[];
};

const POLICY_LABEL: Record<CancellationPolicy, string> = {
  flexible: 'Linh hoạt (flexible)',
  moderate: 'Vừa phải (moderate)',
  strict: 'Nghiêm ngặt (strict)',
};

const vnd = (n: number) => `${n.toLocaleString('vi-VN')}đ`;
const latest = (...dates: Date[]) => new Date(Math.max(...dates.map((d) => d.getTime())));

function policyText(h: Homestay): string {
  const days = FREE_CANCELLATION_DAYS[h.cancellationPolicy];
  return [
    `Chính sách hủy của ${h.name}: ${POLICY_LABEL[h.cancellationPolicy]}.`,
    `Khách được hủy miễn phí nếu hủy trước ít nhất ${days} ngày so với ngày nhận phòng (tính từ 0 giờ ngày nhận phòng, giờ Việt Nam).`,
    `Đơn đang chờ xác nhận có thể hủy ngay bất cứ lúc nào.`,
    `Sau thời hạn ${days} ngày, yêu cầu hủy đơn đã xác nhận sẽ được gửi cho chủ nhà duyệt; đơn giữ nguyên cho tới khi chủ nhà quyết định.`,
    `Giờ nhận phòng: ${h.checkInTime}. Giờ trả phòng: ${h.checkOutTime}.`,
  ].join('\n');
}

export function buildHomestayDocs(h: HomestayForDocs): SourceDoc[] {
  const base = { province: h.province, homestayId: h.id, source: 'homestay' };
  const doc = (suffix: string, docType: DocType, title: string, content: string, updatedAt: Date): SourceDoc => ({
    docId: `homestay:${h.id}:${suffix}`,
    docType,
    title,
    content,
    metadata: { ...base, updatedAt: updatedAt.toISOString() },
  });
  const rooms = h.rooms.filter((r) => r.deletedAt === null);
  const location = [h.address, h.district, h.province].filter(Boolean).join(', ');

  const docs: SourceDoc[] = [
    doc(
      'overview',
      'homestay_overview',
      `${h.name} – ${h.province}`,
      [
        `# ${h.name}`,
        `Địa chỉ: ${location}.`,
        h.description,
        `Nhận phòng từ ${h.checkInTime}, trả phòng trước ${h.checkOutTime}.`,
        rooms.length
          ? `Các loại phòng: ${rooms.map((r) => `${r.name} (${r.roomType}, tối đa ${r.capacity} khách)`).join('; ')}.`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
      h.updatedAt,
    ),
    doc('rules', 'house_rules', `Nội quy ${h.name}`, `# Nội quy ${h.name}\n\n${h.houseRules}`, h.updatedAt),
    doc('policy', 'cancellation_policy', `Chính sách hủy ${h.name}`, policyText(h), h.updatedAt),
  ];

  if (h.reviews.length) {
    const avg = h.reviews.reduce((s, r) => s + r.rating, 0) / h.reviews.length;
    docs.push(
      doc(
        'reviews',
        'reviews',
        `Đánh giá của khách về ${h.name}`,
        [
          `# Đánh giá của khách về ${h.name}`,
          `Điểm trung bình ${avg.toFixed(1)}/5 từ ${h.reviews.length} đánh giá.`,
          ...h.reviews.map((r) => `- ${r.rating}/5: ${r.comment}`),
        ].join('\n'),
        latest(h.updatedAt, ...h.reviews.map((r) => r.createdAt)),
      ),
    );
  }

  for (const r of rooms) {
    const amenities = r.amenities.map((a) => a.amenity.name);
    docs.push({
      docId: `room:${r.id}`,
      docType: 'room',
      title: `${r.name} – ${h.name}`,
      content: [
        `# ${r.name} tại ${h.name} (${h.province})`,
        `Loại phòng: ${r.roomType}. Sức chứa tối đa ${r.capacity} khách.${r.areaM2 ? ` Diện tích ${r.areaM2} m².` : ''}`,
        `Giá tham khảo: ${vnd(r.pricePerNight)}/đêm${r.weekendPrice != null ? `, tối thứ Sáu và thứ Bảy ${vnd(r.weekendPrice)}/đêm` : ''}.`,
        amenities.length ? `Tiện ích: ${amenities.join(', ')}.` : '',
        r.description,
      ]
        .filter(Boolean)
        .join('\n\n'),
      metadata: { ...base, roomId: r.id, updatedAt: r.updatedAt.toISOString() },
    });
  }
  return docs;
}

export function buildKnowledgeDoc(k: KnowledgeDoc): SourceDoc {
  return {
    docId: `kb:${k.id}`,
    docType: k.docType as DocType,
    title: k.title,
    content: k.content,
    metadata: {
      ...(k.province ? { province: k.province } : {}),
      updatedAt: k.updatedAt.toISOString(),
      source: k.source,
    },
  };
}

/** Published homestays (optionally restricted to `ids`) with everything the builders need. */
async function loadHomestays(ids?: number[]): Promise<HomestayForDocs[]> {
  const homestays = await prisma.homestay.findMany({
    where: { ...PUBLIC_HOMESTAY_WHERE, ...(ids ? { id: { in: ids } } : {}) },
    include: { rooms: { include: { amenities: { include: { amenity: true } } }, orderBy: { id: 'asc' } } },
    orderBy: { id: 'asc' },
  });
  if (!homestays.length) return [];
  const reviews = await prisma.review.findMany({
    where: { ...VISIBLE_REVIEW_WHERE, booking: { room: { homestayId: { in: homestays.map((h) => h.id) } } } },
    select: { rating: true, comment: true, createdAt: true, booking: { select: { room: { select: { homestayId: true } } } } },
    orderBy: { createdAt: 'asc' },
  });
  const reviewsByHomestay = new Map<number, HomestayForDocs['reviews']>();
  for (const { rating, comment, createdAt, booking } of reviews) {
    const homestayId = booking.room.homestayId;
    if (!reviewsByHomestay.has(homestayId)) reviewsByHomestay.set(homestayId, []);
    reviewsByHomestay.get(homestayId)!.push({ rating, comment, createdAt });
  }
  return homestays.map((h) => ({ ...h, reviews: reviewsByHomestay.get(h.id) ?? [] }));
}

const toSourceDocs = (homestays: HomestayForDocs[], kbs: KnowledgeDoc[]): SourceDoc[] => [
  ...homestays.flatMap(buildHomestayDocs),
  ...kbs.map(buildKnowledgeDoc),
];

const DOC_ID = /^(?:homestay:(\d+):(?:overview|rules|policy|reviews)|room:(\d+)|kb:(\d+))$/;

/**
 * Feed for ai-service ingestion:
 * - homestayId → every doc of that homestay ([] when it is not published, so a re-index removes it);
 * - docIds → exactly those docs (unknown ids are skipped);
 * - neither → every published homestay plus every knowledge doc.
 */
export async function fetchSourceDocs(opts: { homestayId?: number; docIds?: string[] }): Promise<SourceDoc[]> {
  if (opts.homestayId != null) {
    return (await loadHomestays([opts.homestayId])).flatMap(buildHomestayDocs);
  }
  if (opts.docIds) return docsByIds(opts.docIds);
  const [homestays, kbs] = await Promise.all([
    loadHomestays(),
    prisma.knowledgeDoc.findMany({ orderBy: { id: 'asc' } }),
  ]);
  return toSourceDocs(homestays, kbs);
}

/** Build every homestay/knowledge doc the ids point at (a room id pulls in its homestay), keep only the wanted ones. */
async function docsByIds(docIds: string[]): Promise<SourceDoc[]> {
  const wanted = new Set(docIds);
  const homestayIds = new Set<number>();
  const roomIds: number[] = [];
  const kbIds: number[] = [];
  for (const id of wanted) {
    const m = DOC_ID.exec(id);
    if (!m) continue;
    if (m[1]) homestayIds.add(Number(m[1]));
    if (m[2]) roomIds.push(Number(m[2]));
    if (m[3]) kbIds.push(Number(m[3]));
  }
  if (roomIds.length) {
    const rooms = await prisma.room.findMany({ where: { id: { in: roomIds } }, select: { homestayId: true } });
    rooms.forEach((r) => homestayIds.add(r.homestayId));
  }
  const [homestays, kbs] = await Promise.all([
    homestayIds.size ? loadHomestays([...homestayIds]) : Promise.resolve([]),
    kbIds.length ? prisma.knowledgeDoc.findMany({ where: { id: { in: kbIds } } }) : Promise.resolve([]),
  ]);
  return toSourceDocs(homestays, kbs).filter((d) => wanted.has(d.docId));
}
