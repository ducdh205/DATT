import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { bookingInclude, EARNING_STATUSES, serializeBooking } from '../models/booking.model';
import type { AuthUser } from '../models/user.model';
import { managedHomestaysWhere } from '../utils/ownership';
import { pageArgs, pageMeta } from '../utils/pagination';
import type { ListBookingsQuery } from '../validators/booking.validator';
import { loadRefusedRequests, loadWaitingRequests } from './booking-request.service';

/** Đơn nhận phòng muộn nhất đứng trước. */
const orderBy: Prisma.BookingOrderByWithRelationInput[] = [{ checkIn: 'desc' }, { id: 'desc' }];

/** Số sao khách đã chấm cho từng đơn: id đơn → số sao. */
async function loadRatings(bookingIds: number[]) {
  const reviews = await prisma.review.findMany({
    where: { bookingId: { in: bookingIds } },
    select: { bookingId: true, rating: true },
  });
  return new Map(reviews.map((review) => [review.bookingId, review.rating]));
}

/** Tên và số điện thoại của chủ nhà: id chủ nhà → liên hệ. */
async function loadHosts(hostIds: number[]) {
  const hosts = await prisma.user.findMany({
    where: { id: { in: hostIds } },
    select: { id: true, name: true, phone: true },
  });
  return new Map(hosts.map((host) => [host.id, { name: host.name, phone: host.phone }]));
}

/** Đơn của khách, kèm: số sao đã chấm, yêu cầu hủy/đổi ngày đang chờ hoặc vừa bị từ chối, và liên hệ chủ nhà khi đơn đã được xác nhận. */
export async function listMine(user: AuthUser, query: ListBookingsQuery) {
  const where: Prisma.BookingWhereInput = { guestId: user.id, status: query.status };
  const [bookings, total] = await Promise.all([
    prisma.booking.findMany({ where, include: bookingInclude, orderBy, ...pageArgs(query) }),
    prisma.booking.count({ where }),
  ]);

  const [ratings, waitingRequestsOf, refusedRequestOf, hosts] = await Promise.all([
    loadRatings(bookings.map((booking) => booking.id)),
    loadWaitingRequests({ requestedBy: user.id }),
    loadRefusedRequests(user.id),
    loadHosts(bookings.map((booking) => booking.room.homestay.hostId)),
  ]);

  const data = bookings.map((booking) => {
    const isAccepted = EARNING_STATUSES.includes(booking.status); // chủ nhà đã nhận đơn; ở xong vẫn cần gọi khi quên đồ
    return {
      ...serializeBooking(booking),
      reviewRating: ratings.get(booking.id) ?? null,
      ...waitingRequestsOf(booking.id),
      refusedRequest: booking.status === 'confirmed' ? refusedRequestOf(booking.id) : null,
      host: isAccepted ? (hosts.get(booking.room.homestay.hostId) ?? null) : null,
    };
  });
  return { data, meta: pageMeta(query, total) };
}

/** Đơn thuộc các homestay của chủ nhà, kèm tên, số điện thoại khách và yêu cầu hủy/đổi ngày khách đang chờ trả lời. */
export async function listForHost(user: AuthUser, query: ListBookingsQuery) {
  const homestay = managedHomestaysWhere(user);
  const where: Prisma.BookingWhereInput = { room: { homestay }, status: query.status };
  const [bookings, total, waitingRequestsOf] = await Promise.all([
    prisma.booking.findMany({
      where,
      include: { ...bookingInclude, guest: { select: { id: true, name: true, phone: true } } },
      orderBy,
      ...pageArgs(query),
    }),
    prisma.booking.count({ where }),
    loadWaitingRequests({ homestay }),
  ]);
  const data = bookings.map((booking) => ({
    ...serializeBooking(booking),
    guest: booking.guest,
    ...waitingRequestsOf(booking.id),
  }));
  return { data, meta: pageMeta(query, total) };
}
