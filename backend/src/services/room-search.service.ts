import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { roomInclude, serializeRoom } from '../models/room.model';
import type { AuthUser } from '../models/user.model';
import { dateOnly, todayVN } from '../utils/dates';
import { HttpError, notFound } from '../utils/http-error';
import { blockedWhere, overlapWhere } from '../utils/overlap';
import { canManage } from '../utils/ownership';
import { pageArgs, pageMeta } from '../utils/pagination';
import { assertValidStay, calcTotalPrice, hasWeekendNight } from '../utils/pricing';
import { HOST_STATUS_SELECT, isPublicHomestay, PUBLIC_HOMESTAY_WHERE } from '../utils/visibility';
import type { AvailabilityQuery, SearchRoomsQuery, StayQuery } from '../validators/room.validator';
import { NO_RATING, roomRatings } from './rating.service';

/** Ngày ở khách đã chọn; null nếu khách chưa chọn ngày. */
function readStay(query: SearchRoomsQuery): StayQuery | null {
  const { checkIn, checkOut } = query;
  if (!checkIn && !checkOut) return null;
  if (!checkIn || !checkOut) throw new HttpError(400, 'INVALID_DATES', 'Cần cả ngày nhận và ngày trả phòng');
  assertValidStay(checkIn, checkOut, todayVN());
  return { checkIn, checkOut };
}

function priceFor(room: { pricePerNight: number; weekendPrice: number | null }, stay: StayQuery) {
  const { nights, total } = calcTotalPrice(room, stay.checkIn, stay.checkOut);
  return { nights, totalPrice: total };
}

const searchInclude = {
  amenities: { include: { amenity: true } },
  homestay: true,
  images: { orderBy: { sortOrder: 'asc' }, take: 1 },
} satisfies Prisma.RoomInclude;

type FoundRoom = Prisma.RoomGetPayload<{ include: typeof searchInclude }>;

function buildWhere(query: SearchRoomsQuery, stay: StayQuery | null): Prisma.RoomWhereInput {
  // Mỗi tiện ích là một điều kiện riêng: phòng phải có đủ tất cả.
  const conditions: Prisma.RoomWhereInput[] = query.amenities.map((code) => ({
    amenities: { some: { amenity: { code } } },
  }));
  if (query.q) {
    conditions.push({ OR: [{ name: { contains: query.q } }, { homestay: { name: { contains: query.q } } }] });
  }
  if (stay) {
    const checkIn = dateOnly(stay.checkIn);
    const checkOut = dateOnly(stay.checkOut);
    conditions.push({ bookings: { none: overlapWhere(checkIn, checkOut) }, blocks: { none: blockedWhere(checkIn, checkOut) } });
  }
  // Lọc theo giá đêm cao nhất của kỳ ở: có tối thứ Sáu, thứ Bảy thì dùng giá cuối tuần. Giá tối thiểu và tối đa
  // phải so với cùng một giá, nếu không phòng 450.000đ (cuối tuần 600.000đ) sẽ không thuộc khoảng giá nào.
  const price = { gte: query.minPrice, lte: query.maxPrice };
  if (stay && hasWeekendNight(stay.checkIn, stay.checkOut)) {
    conditions.push({ OR: [{ weekendPrice: null, pricePerNight: price }, { weekendPrice: { not: null, ...price } }] });
  } else {
    conditions.push({ pricePerNight: price });
  }

  // Giá trị undefined (khách không lọc) được Prisma bỏ qua.
  return {
    deletedAt: null,
    status: 'active',
    homestay: { ...PUBLIC_HOMESTAY_WHERE, province: query.province },
    capacity: { gte: query.guests },
    AND: conditions,
  };
}

/** Một trang phòng, sắp theo giá mỗi đêm hoặc theo id. */
async function pageByNightPrice(where: Prisma.RoomWhereInput, query: SearchRoomsQuery): Promise<FoundRoom[]> {
  const orderBy: Prisma.RoomOrderByWithRelationInput[] = [{ id: 'asc' }];
  if (query.sort === 'price_asc') orderBy.unshift({ pricePerNight: 'asc' });
  if (query.sort === 'price_desc') orderBy.unshift({ pricePerNight: 'desc' });
  return prisma.room.findMany({ where, include: searchInclude, orderBy, ...pageArgs(query) });
}

/**
 * Một trang phòng, sắp theo tổng tiền cả kỳ ở. Tổng tiền do code tính ra nên MySQL không sắp xếp được:
 * 1. lấy giá của mọi phòng phù hợp rồi tự sắp xếp; 2. cắt lấy một trang; 3. tải đầy đủ các phòng trong trang đó.
 */
async function pageByStayTotal(where: Prisma.RoomWhereInput, query: SearchRoomsQuery, stay: StayQuery): Promise<FoundRoom[]> {
  const prices = await prisma.room.findMany({ where, select: { id: true, pricePerNight: true, weekendPrice: true } });
  const totals = prices.map((room) => ({ id: room.id, total: priceFor(room, stay).totalPrice }));
  const direction = query.sort === 'price_desc' ? -1 : 1;
  totals.sort((a, b) => direction * (a.total - b.total) || a.id - b.id);

  const { skip, take } = pageArgs(query);
  const pageIds = totals.slice(skip, skip + take).map((room) => room.id);
  const rooms = await prisma.room.findMany({ where: { id: { in: pageIds } }, include: searchInclude });
  return rooms.sort((a, b) => pageIds.indexOf(a.id) - pageIds.indexOf(b.id)); // MySQL không giữ thứ tự của pageIds
}

export async function searchRooms(query: SearchRoomsQuery) {
  const stay = readStay(query);
  const where = buildWhere(query, stay);
  const [rooms, total] = await Promise.all([
    query.sort && stay ? pageByStayTotal(where, query, stay) : pageByNightPrice(where, query),
    prisma.room.count({ where }),
  ]);

  const ratings = await roomRatings(rooms.map((room) => room.id));
  const data = rooms.map((room) => ({
    id: room.id,
    name: room.name,
    roomType: room.roomType,
    capacity: room.capacity,
    pricePerNight: room.pricePerNight,
    weekendPrice: room.weekendPrice,
    amenities: room.amenities.map((a) => a.amenity.code).sort(),
    homestay: {
      id: room.homestay.id,
      name: room.homestay.name,
      province: room.homestay.province,
      district: room.homestay.district,
    },
    coverImage: room.images[0]?.url ?? null,
    ...(ratings.get(room.id) ?? NO_RATING),
    ...(stay && priceFor(room, stay)), // số đêm và tổng tiền, chỉ có khi khách đã chọn ngày
  }));
  return { data, meta: pageMeta(query, total) };
}

/** Phòng chưa xóa, thuộc homestay mà người xem được thấy. */
async function visibleRoom(id: number, user?: AuthUser) {
  const room = await prisma.room.findFirst({
    where: { id, deletedAt: null },
    include: { ...roomInclude, homestay: { include: HOST_STATUS_SELECT } },
  });
  if (!room) throw notFound('Không tìm thấy phòng');
  if (!isPublicHomestay(room.homestay) && !canManage(user, room.homestay)) throw notFound('Không tìm thấy phòng');
  return room;
}

export async function getRoom(id: number, user?: AuthUser) {
  const { homestay, ...room } = await visibleRoom(id, user);
  return {
    ...serializeRoom(room),
    homestay: {
      id: homestay.id,
      name: homestay.name,
      province: homestay.province,
      district: homestay.district,
      address: homestay.address,
      cancellationPolicy: homestay.cancellationPolicy,
      checkInTime: homestay.checkInTime,
      checkOutTime: homestay.checkOutTime,
    },
  };
}

/**
 * Phòng còn trống không, giá bao nhiêu.
 * - `movingBookingId`: khách đang đổi ngày đơn này của mình, nên không tính nó là trùng ngày.
 * - `closedByHost`: chủ nhà đã chặn những ngày này, không phải có người đặt.
 * - `yourBookingCode`: mã đơn của chính người hỏi đang giữ những ngày này, để không báo là "có người đặt".
 */
export async function availability(id: number, query: AvailabilityQuery, user?: AuthUser) {
  const { checkIn, checkOut, movingBookingId } = query;
  assertValidStay(checkIn, checkOut, todayVN());
  const start = dateOnly(checkIn);
  const end = dateOnly(checkOut);
  const [room, overlapping, blocked] = await Promise.all([
    visibleRoom(id, user),
    prisma.booking.findMany({
      where: { roomId: id, ...overlapWhere(start, end) },
      select: { id: true, code: true, guestId: true },
    }),
    prisma.roomBlock.count({ where: { roomId: id, ...blockedWhere(start, end) } }),
  ]);
  const ownBookings = overlapping.filter((booking) => booking.guestId === user?.id);
  const isMoving = ownBookings.some((booking) => booking.id === movingBookingId);
  const takenCount = overlapping.length - (isMoving ? 1 : 0);
  return {
    available: takenCount === 0 && blocked === 0 && room.status === 'active',
    closedByHost: blocked > 0,
    yourBookingCode: ownBookings[0]?.code ?? null,
    ...priceFor(room, { checkIn, checkOut }),
  };
}
