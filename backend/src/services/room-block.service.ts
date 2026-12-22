import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { serializeBlock } from '../models/room.model';
import type { AuthUser } from '../models/user.model';
import { addDays, dateOnly, todayVN } from '../utils/dates';
import { withRoomLock } from '../utils/db-lock';
import { HttpError, notFound } from '../utils/http-error';
import { blockedWhere, overlapWhere } from '../utils/overlap';
import { MAX_DAYS_AHEAD, nightsBetween } from '../utils/pricing';
import type { BlockRoomInput } from '../validators/room.validator';
import { findManagedRoom } from './room.service';

/** Chủ nhà chặn vài ngày của một phòng (sửa phòng, để nhà dùng), rồi mở lại khi cần. */

function assertValidPeriod({ from, to }: BlockRoomInput, today: string) {
  const invalid = (message: string) => new HttpError(400, 'INVALID_DATES', message);
  if (to < from) throw invalid('Ngày cuối phải từ ngày đầu trở đi');
  if (from < today) throw invalid('Không chặn được ngày đã qua');
  if (nightsBetween(today, to) > MAX_DAYS_AHEAD) throw invalid('Chỉ chặn được trong vòng 1 năm tới');
}

/** Báo lỗi nếu những đêm này đã có khách đặt hoặc đã chặn rồi. Phải gọi bên trong withRoomLock. */
async function assertCanBlock(tx: Prisma.TransactionClient, roomId: number, start: Date, end: Date) {
  const booking = await tx.booking.findFirst({
    where: { roomId, ...overlapWhere(start, end) },
    orderBy: { checkIn: 'asc' },
    select: { code: true },
  });
  if (booking) {
    throw new HttpError(409, 'ROOM_HAS_BOOKINGS', `Đơn ${booking.code} đang giữ phòng trong những ngày này. Xử lý đơn đó trước rồi mới chặn được.`);
  }
  const alreadyBlocked = await tx.roomBlock.count({ where: { roomId, ...blockedWhere(start, end) } });
  if (alreadyBlocked > 0) throw new HttpError(409, 'ALREADY_BLOCKED', 'Có ngày trong khoảng này đã chặn rồi');
}

export async function blockRoom(user: AuthUser, roomId: number, input: BlockRoomInput) {
  await findManagedRoom(user, roomId);
  assertValidPeriod(input, todayVN());
  const firstNight = dateOnly(input.from);
  const lastNight = dateOnly(input.to);
  const block = await withRoomLock(roomId, async (tx) => {
    await assertCanBlock(tx, roomId, firstNight, addDays(lastNight, 1));
    return tx.roomBlock.create({ data: { roomId, firstNight, lastNight, reason: input.reason || null } });
  });
  return { roomId, ...serializeBlock(block) };
}

export async function unblockRoom(user: AuthUser, roomId: number, blockId: number) {
  await findManagedRoom(user, roomId);
  const { count } = await prisma.roomBlock.deleteMany({ where: { id: blockId, roomId } });
  if (count === 0) throw notFound('Những ngày này đã được mở lại rồi');
  return { id: blockId, deleted: true };
}
