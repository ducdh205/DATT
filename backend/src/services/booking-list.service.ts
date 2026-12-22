import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import type { LateCancellationPayload } from '../models/approval.model';
import { bookingInclude, serializeBooking } from '../models/booking.model';
import type { AuthUser } from '../models/user.model';
import { managedHomestaysWhere } from '../utils/ownership';
import { pageArgs, pageMeta } from '../utils/pagination';
import type { ListBookingsQuery } from '../validators/booking.validator';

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

/** Id các đơn mà khách đã xin hủy muộn và đang chờ chủ nhà trả lời. */
async function loadCancelRequests(guestId: number) {
  const requests = await prisma.approvalRequest.findMany({
    where: { type: 'late_cancellation', status: 'pending', requestedBy: guestId },
    select: { payload: true },
  });
  return new Set(requests.map((request) => (request.payload as LateCancellationPayload).bookingId));
}

/** Tên và số điện thoại của chủ nhà: id chủ nhà → liên hệ. */
async function loadHosts(hostIds: number[]) {
  const hosts = await prisma.user.findMany({
    where: { id: { in: hostIds } },
    select: { id: true, name: true, phone: true },
  });
  return new Map(hosts.map((host) => [host.id, { name: host.name, phone: host.phone }]));
}

/** Đơn của khách, kèm: số sao đã chấm, có đang xin hủy không, và liên hệ chủ nhà khi đơn đã được xác nhận. */
export async function listMine(user: AuthUser, query: ListBookingsQuery) {
  const where: Prisma.BookingWhereInput = { guestId: user.id, status: query.status };
  const [bookings, total] = await Promise.all([
    prisma.booking.findMany({ where, include: bookingInclude, orderBy, ...pageArgs(query) }),
    prisma.booking.count({ where }),
  ]);

  const [ratings, cancelRequests, hosts] = await Promise.all([
    loadRatings(bookings.map((booking) => booking.id)),
    loadCancelRequests(user.id),
    loadHosts(bookings.map((booking) => booking.room.homestay.hostId)),
  ]);

  const data = bookings.map((booking) => {
    const isAccepted = booking.status === 'confirmed' || booking.status === 'checked_in';
    return {
      ...serializeBooking(booking),
      reviewRating: ratings.get(booking.id) ?? null,
      cancelRequested: cancelRequests.has(booking.id),
      host: isAccepted ? (hosts.get(booking.room.homestay.hostId) ?? null) : null,
    };
  });
  return { data, meta: pageMeta(query, total) };
}

/** Đơn thuộc các homestay của chủ nhà, kèm tên và số điện thoại khách để đón khách. */
export async function listForHost(user: AuthUser, query: ListBookingsQuery) {
  const where: Prisma.BookingWhereInput = {
    room: { homestay: managedHomestaysWhere(user) },
    status: query.status,
  };
  const [bookings, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      include: { ...bookingInclude, guest: { select: { id: true, name: true, phone: true } } },
      orderBy,
      ...pageArgs(query),
    }),
    prisma.booking.count({ where }),
  ]);
  const data = bookings.map((booking) => ({ ...serializeBooking(booking), guest: booking.guest }));
  return { data, meta: pageMeta(query, total) };
}
