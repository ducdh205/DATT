import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { HttpError, notFound } from '../utils/http-error';
import { pageArgs, pageMeta } from '../utils/pagination';
import type { AdminHomestayState, ListAdminHomestaysQuery } from '../validators/admin.validator';
import type { Notifier } from './notifier.service';
import { NO_RATING, homestayRatings } from './rating.service';

// status `hidden` is only ever set by the host deleting the homestay; admin hiding is adminHiddenAt.
const STATE_WHERE: Record<AdminHomestayState, Prisma.HomestayWhereInput> = {
  deleted: { status: 'hidden' },
  admin_hidden: { status: { not: 'hidden' }, adminHiddenAt: { not: null } },
  published: { status: 'published', adminHiddenAt: null },
  pending_review: { status: 'pending_review', adminHiddenAt: null },
};

const include = {
  host: { select: { id: true, name: true, email: true, status: true } },
  _count: { select: { rooms: { where: { deletedAt: null } } } },
} satisfies Prisma.HomestayInclude;
type Row = Prisma.HomestayGetPayload<{ include: typeof include }>;

function stateOf(h: Pick<Row, 'status' | 'adminHiddenAt'>): AdminHomestayState {
  if (h.status === 'hidden') return 'deleted';
  if (h.adminHiddenAt) return 'admin_hidden';
  return h.status;
}

function serialize(h: Row, rating = NO_RATING) {
  return {
    id: h.id,
    name: h.name,
    province: h.province,
    host: h.host,
    roomCount: h._count.rooms,
    state: stateOf(h),
    adminHiddenAt: h.adminHiddenAt,
    adminHiddenReason: h.adminHiddenReason,
    rating: rating.rating,
    reviewCount: rating.reviewCount,
    createdAt: h.createdAt,
  };
}

export async function listHomestays(q: ListAdminHomestaysQuery) {
  const where: Prisma.HomestayWhereInput = {
    ...(q.state ? STATE_WHERE[q.state] : {}),
    ...(q.province ? { province: q.province } : {}),
    ...(q.q ? { OR: [{ name: { contains: q.q } }, { host: { name: { contains: q.q } } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.homestay.findMany({ where, include, orderBy: { id: 'desc' }, ...pageArgs(q) }),
    prisma.homestay.count({ where }),
  ]);
  const ratings = await homestayRatings(rows.map((h) => h.id));
  return { data: rows.map((h) => serialize(h, ratings.get(h.id))), meta: pageMeta(q, total) };
}

const wrongState = (message: string) => new HttpError(409, 'INVALID_STATUS', message);

async function setHidden(id: number, reason: string | null, notifier: Notifier) {
  const h = await prisma.homestay.findUnique({ where: { id } });
  if (!h) throw notFound('Không tìm thấy homestay');
  const state = stateOf(h);
  if (reason !== null && state === 'deleted') throw wrongState('Homestay đã bị chủ nhà xóa');
  if (reason === null && state !== 'admin_hidden') throw wrongState('Homestay không ở trạng thái bị admin ẩn');
  const updated = await prisma.homestay.update({
    where: { id },
    data: reason === null ? { adminHiddenAt: null, adminHiddenReason: null } : { adminHiddenAt: new Date(), adminHiddenReason: reason },
    include,
  });
  notifier.syncHomestay(id);
  const ratings = await homestayRatings([id]);
  return serialize(updated, ratings.get(id));
}

export const hideHomestay = (id: number, reason: string, notifier: Notifier) => setHidden(id, reason, notifier);
export const unhideHomestay = (id: number, notifier: Notifier) => setHidden(id, null, notifier);
