import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { HttpError, notFound } from '../utils/http-error';
import { pageArgs, pageMeta } from '../utils/pagination';
import type { AdminHomestayState, ListAdminHomestaysQuery } from '../validators/admin.validator';
import { syncHomestay } from './notifier.service';
import { NO_RATING, homestayRatings, type RatingSummary } from './rating.service';

/**
 * Trạng thái admin nhìn thấy, ghép từ hai cột:
 * - status = 'hidden': chủ nhà đã xóa homestay;
 * - adminHiddenAt có giá trị: admin đang ẩn homestay.
 */
const STATE_WHERE: Record<AdminHomestayState, Prisma.HomestayWhereInput> = {
  deleted: { status: 'hidden' },
  admin_hidden: { status: { not: 'hidden' }, adminHiddenAt: { not: null } },
  published: { status: 'published', adminHiddenAt: null },
  pending_review: { status: 'pending_review', adminHiddenAt: null },
  rejected: { status: 'rejected', adminHiddenAt: null },
};

const include = {
  host: { select: { id: true, name: true, email: true, status: true } },
  _count: { select: { rooms: { where: { deletedAt: null } } } },
} satisfies Prisma.HomestayInclude;

type HomestayRow = Prisma.HomestayGetPayload<{ include: typeof include }>;

function stateOf(homestay: Pick<HomestayRow, 'status' | 'adminHiddenAt'>): AdminHomestayState {
  if (homestay.status === 'hidden') return 'deleted';
  if (homestay.adminHiddenAt) return 'admin_hidden';
  return homestay.status;
}

function serialize(homestay: HomestayRow, rating: RatingSummary = NO_RATING) {
  return {
    id: homestay.id,
    name: homestay.name,
    province: homestay.province,
    host: homestay.host,
    roomCount: homestay._count.rooms,
    state: stateOf(homestay),
    adminHiddenAt: homestay.adminHiddenAt,
    adminHiddenReason: homestay.adminHiddenReason,
    rating: rating.rating,
    reviewCount: rating.reviewCount,
    createdAt: homestay.createdAt,
  };
}

export async function listHomestays(query: ListAdminHomestaysQuery) {
  const where: Prisma.HomestayWhereInput = query.state ? { ...STATE_WHERE[query.state] } : {};
  if (query.province) where.province = query.province;
  if (query.q) where.OR = [{ name: { contains: query.q } }, { host: { name: { contains: query.q } } }];

  const [homestays, total] = await Promise.all([
    prisma.homestay.findMany({ where, include, orderBy: { id: 'desc' }, ...pageArgs(query) }),
    prisma.homestay.count({ where }),
  ]);
  const ratings = await homestayRatings(homestays.map((h) => h.id));
  return { data: homestays.map((h) => serialize(h, ratings.get(h.id))), meta: pageMeta(query, total) };
}

const wrongState = (message: string) => new HttpError(409, 'INVALID_STATUS', message);

async function findState(id: number): Promise<AdminHomestayState> {
  const homestay = await prisma.homestay.findUnique({ where: { id } });
  if (!homestay) throw notFound('Không tìm thấy homestay');
  return stateOf(homestay);
}

async function saveHidden(id: number, data: { adminHiddenAt: Date | null; adminHiddenReason: string | null }) {
  const homestay = await prisma.homestay.update({ where: { id }, data, include });
  syncHomestay(id);
  const ratings = await homestayRatings([id]);
  return serialize(homestay, ratings.get(id));
}

export async function hideHomestay(id: number, reason: string) {
  if ((await findState(id)) === 'deleted') throw wrongState('Homestay đã bị chủ nhà xóa');
  return saveHidden(id, { adminHiddenAt: new Date(), adminHiddenReason: reason });
}

export async function unhideHomestay(id: number) {
  if ((await findState(id)) !== 'admin_hidden') throw wrongState('Homestay không ở trạng thái bị admin ẩn');
  return saveHidden(id, { adminHiddenAt: null, adminHiddenReason: null });
}
