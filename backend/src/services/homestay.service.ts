import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { BLOCKING_STATUSES } from '../models/booking.model';
import { homestayDetailInclude, serializeHomestayDetail } from '../models/homestay.model';
import type { AuthUser } from '../models/user.model';
import { HttpError, notFound } from '../utils/http-error';
import { assertNoFutureBookings } from '../utils/overlap';
import { assertCanManage, canManage, managedHomestaysWhere } from '../utils/ownership';
import { pageArgs, pageMeta } from '../utils/pagination';
import { assertSensibleStayTimes } from '../utils/stay-times';
import { HOST_STATUS_SELECT, isPublicHomestay, PUBLIC_HOMESTAY_WHERE } from '../utils/visibility';
import type { CreateHomestayInput, ListHomestaysQuery, UpdateHomestayInput } from '../validators/homestay.validator';
import { syncHomestay } from './notifier.service';
import { NO_RATING, homestayRating, homestayRatings } from './rating.service';

const homestayNotFound = () => notFound('Không tìm thấy homestay');

// ----- Xem -----

/** Lần admin trả lời yêu cầu đăng gần nhất. */
const lastDecision = {
  where: { type: 'homestay_publish', status: { not: 'pending' } },
  orderBy: { decidedAt: 'desc' },
  take: 1,
  select: { status: true, decisionReason: true, decidedAt: true },
} satisfies Prisma.Homestay$approvalsArgs;

export async function listHomestays(query: ListHomestaysQuery) {
  const where: Prisma.HomestayWhereInput = { ...PUBLIC_HOMESTAY_WHERE, province: query.province };
  if (query.q) where.OR = [{ name: { contains: query.q } }, { description: { contains: query.q } }];

  const [homestays, total] = await Promise.all([
    prisma.homestay.findMany({ where, orderBy: { id: 'asc' }, ...pageArgs(query) }),
    prisma.homestay.count({ where }),
  ]);
  return { data: homestays, meta: pageMeta(query, total) };
}

/** Trang quản lý của chủ nhà: homestay của họ ở mọi trạng thái, kèm phòng và câu trả lời của admin (admin thấy tất cả). */
export async function listForHost(user: AuthUser) {
  const homestays = await prisma.homestay.findMany({
    where: managedHomestaysWhere(user),
    include: { ...homestayDetailInclude, approvals: lastDecision },
    orderBy: { id: 'asc' },
  });
  return homestays.map(({ approvals: [decision], ...homestay }) => ({
    ...serializeHomestayDetail(homestay),
    rejectReason: homestay.status === 'rejected' ? (decision?.decisionReason ?? null) : null,
    approvedAt: homestay.status === 'published' && decision?.status === 'approved' ? decision.decidedAt : null,
  }));
}

export async function getHomestay(id: number, user?: AuthUser) {
  const found = await prisma.homestay.findUnique({
    where: { id },
    include: { ...homestayDetailInclude, ...HOST_STATUS_SELECT },
  });
  if (!found || !(await canSee(found, user))) throw homestayNotFound();

  const { host: _host, ...homestay } = found; // host chỉ dùng để kiểm tra quyền xem, không trả ra ngoài
  return { ...serializeHomestayDetail(homestay), ...(await homestayRating(id)) };
}

type HomestayToCheck = Parameters<typeof isPublicHomestay>[0] & { id: number; hostId: number };

/**
 * Ai được xem một homestay:
 * - đang công khai: mọi người;
 * - đang bị ẩn, chờ duyệt hoặc bị từ chối: chủ nhà, admin, và khách còn đơn ở đó (họ vẫn cần địa chỉ, giờ nhận phòng).
 */
async function canSee(homestay: HomestayToCheck, user?: AuthUser): Promise<boolean> {
  if (isPublicHomestay(homestay) || canManage(user, homestay)) return true;
  if (user?.role !== 'guest') return false;

  const openBookings = await prisma.booking.count({
    where: { guestId: user.id, status: { in: BLOCKING_STATUSES }, room: { homestayId: homestay.id } },
  });
  return openBookings > 0;
}

/** Homestay mà người xem được phép thấy, nếu không thì 404. */
export async function findVisibleHomestay(id: number, user?: AuthUser) {
  const found = await prisma.homestay.findUnique({ where: { id }, include: HOST_STATUS_SELECT });
  if (!found || !(await canSee(found, user))) throw homestayNotFound();
  const { host: _host, ...homestay } = found;
  return homestay;
}

const SIMILAR_MAX = 8;

/** "Mọi người cũng xem": homestay khác cùng tỉnh còn phòng mở, điểm cao xếp trước, tối đa 8. */
export async function similarHomestays(id: number, user?: AuthUser) {
  const current = await findVisibleHomestay(id, user);
  const candidates = await prisma.homestay.findMany({
    where: {
      ...PUBLIC_HOMESTAY_WHERE,
      province: current.province,
      id: { not: id },
      rooms: { some: { status: 'active' } },
    },
    select: {
      id: true,
      name: true,
      province: true,
      district: true,
      // chỉ lấy phòng rẻ nhất, kèm ảnh đầu tiên của nó
      rooms: {
        where: { status: 'active' },
        orderBy: [{ pricePerNight: 'asc' }, { id: 'asc' }],
        take: 1,
        select: { pricePerNight: true, images: { orderBy: { sortOrder: 'asc' }, take: 1, select: { url: true } } },
      },
    },
  });

  const ratings = await homestayRatings(candidates.map((h) => h.id));
  const cards = candidates.map((homestay) => {
    const cheapestRoom = homestay.rooms[0];
    const { rating, reviewCount } = ratings.get(homestay.id) ?? NO_RATING;
    return {
      id: homestay.id,
      name: homestay.name,
      province: homestay.province,
      district: homestay.district,
      coverImage: cheapestRoom.images[0]?.url ?? null,
      minPrice: cheapestRoom.pricePerNight,
      rating,
      reviewCount,
    };
  });
  // Homestay chưa có điểm tính là -1 để xếp cuối; bằng điểm thì id nhỏ đứng trước.
  cards.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || a.id - b.id);
  return cards.slice(0, SIMILAR_MAX);
}

export async function findHomestay(id: number) {
  const homestay = await prisma.homestay.findUnique({ where: { id } });
  if (!homestay) throw homestayNotFound();
  return homestay;
}

// ----- Tạo, sửa, xóa -----

const DEFAULT_CHECK_IN = '14:00';
const DEFAULT_CHECK_OUT = '12:00';

/** Homestay mới ở trạng thái chờ duyệt, kèm một yêu cầu cho admin. Admin duyệt xong mới hiện ra (approval.service). */
export async function createHomestay(user: AuthUser, input: CreateHomestayInput) {
  assertSensibleStayTimes(input.checkInTime ?? DEFAULT_CHECK_IN, input.checkOutTime ?? DEFAULT_CHECK_OUT);
  return prisma.$transaction(async (tx) => {
    const homestay = await tx.homestay.create({ data: { ...input, hostId: user.id, status: 'pending_review' } });
    await askToPublish(tx, user, homestay);
    return homestay;
  });
}

async function askToPublish(tx: Prisma.TransactionClient, user: AuthUser, homestay: { id: number; name: string }) {
  await tx.approvalRequest.create({
    data: {
      type: 'homestay_publish',
      homestayId: homestay.id,
      requestedBy: user.id,
      payload: { homestayId: homestay.id, name: homestay.name },
    },
  });
}

/** Chủ nhà đã sửa theo góp ý của admin và gửi duyệt lại homestay bị từ chối. */
export async function resubmitHomestay(user: AuthUser, id: number) {
  assertCanManage(user, await findHomestay(id));
  return prisma.$transaction(async (tx) => {
    // Điều kiện status nằm trong câu update: bấm hai lần cũng chỉ tạo một yêu cầu.
    const { count } = await tx.homestay.updateMany({ where: { id, status: 'rejected' }, data: { status: 'pending_review' } });
    if (count === 0) throw new HttpError(409, 'INVALID_STATUS', 'Chỉ gửi duyệt lại được homestay đã bị từ chối');
    const homestay = await tx.homestay.findUniqueOrThrow({ where: { id } });
    await askToPublish(tx, user, homestay);
    return homestay;
  });
}

export async function updateHomestay(user: AuthUser, id: number, input: UpdateHomestayInput) {
  const current = await findHomestay(id);
  assertCanManage(user, current);
  // Chỉ kiểm tra khi có sửa giờ: homestay cũ đang có giờ lạ vẫn sửa được những thông tin khác.
  if (input.checkInTime || input.checkOutTime) {
    assertSensibleStayTimes(input.checkInTime ?? current.checkInTime, input.checkOutTime ?? current.checkOutTime);
  }
  const homestay = await prisma.homestay.update({ where: { id }, data: input });
  syncHomestay(id);
  return homestay;
}

/** Xóa mềm: chỉ ẩn homestay và phòng để giữ lịch sử đơn. Không cho xóa khi còn khách sắp đến. */
export async function deleteHomestay(user: AuthUser, id: number) {
  assertCanManage(user, await findHomestay(id));
  await assertNoFutureBookings({ room: { homestayId: id } }, 'HOMESTAY_HAS_FUTURE_BOOKINGS', 'Homestay');
  await prisma.$transaction([
    prisma.room.updateMany({ where: { homestayId: id, deletedAt: null }, data: { deletedAt: new Date() } }),
    prisma.homestay.update({ where: { id }, data: { status: 'hidden' } }),
  ]);
  syncHomestay(id);
  return { id, deleted: true };
}
