import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { config } from '../config';
import { prisma } from '../config/prisma';
import type { AuthUser } from '../models/user.model';
import { HttpError, notFound } from '../utils/http-error';
import { sniffImageType } from '../utils/image-type';
import { assertCanManage } from '../utils/ownership';

export const MAX_IMAGES_PER_ROOM = 20;
export const UPLOAD_PREFIX = '/uploads/';

const listImages = (roomId: number) =>
  prisma.roomImage.findMany({
    where: { roomId },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    select: { id: true, url: true, sortOrder: true },
  });

async function managedRoom(user: AuthUser, roomId: number) {
  const room = await prisma.room.findFirst({ where: { id: roomId, deletedAt: null }, include: { homestay: true } });
  if (!room) throw notFound('Không tìm thấy phòng');
  assertCanManage(user, room.homestay);
  return room;
}

/** Validate every file first, then write them to <uploadDir>/rooms/<roomId>/ and append them after current photos. */
export async function addRoomImages(user: AuthUser, roomId: number, files: { buffer: Buffer }[]) {
  await managedRoom(user, roomId);
  if (files.length === 0) throw new HttpError(400, 'NO_FILES', 'Chưa chọn ảnh nào');
  const typed = files.map((f) => ({ buffer: f.buffer, ext: sniffImageType(f.buffer) }));
  if (typed.some((f) => !f.ext)) throw new HttpError(400, 'INVALID_IMAGE', 'Chỉ nhận ảnh JPG, PNG hoặc WebP');

  const current = await listImages(roomId);
  if (current.length + files.length > MAX_IMAGES_PER_ROOM) {
    throw new HttpError(400, 'TOO_MANY_IMAGES', `Mỗi phòng tối đa ${MAX_IMAGES_PER_ROOM} ảnh`);
  }

  const dir = path.join(config.uploadDir, 'rooms', String(roomId));
  await fs.mkdir(dir, { recursive: true });
  let next = current.reduce((m, i) => Math.max(m, i.sortOrder + 1), 0);
  for (const f of typed) {
    const file = `${crypto.randomUUID()}.${f.ext}`;
    await fs.writeFile(path.join(dir, file), f.buffer);
    await prisma.roomImage.create({ data: { roomId, url: `${UPLOAD_PREFIX}rooms/${roomId}/${file}`, sortOrder: next++ } });
  }
  return listImages(roomId);
}

/** Remove one photo; an uploaded file is deleted from disk too (errors there are logged, not fatal). */
export async function deleteRoomImage(user: AuthUser, roomId: number, imageId: number) {
  await managedRoom(user, roomId);
  const img = await prisma.roomImage.findFirst({ where: { id: imageId, roomId } });
  if (!img) throw notFound('Không tìm thấy ảnh');
  await prisma.roomImage.delete({ where: { id: imageId } });
  if (img.url.startsWith(UPLOAD_PREFIX)) {
    const file = path.join(config.uploadDir, img.url.slice(UPLOAD_PREFIX.length));
    if (file.startsWith(config.uploadDir + path.sep)) {
      await fs.unlink(file).catch((e) => console.warn(`room image file not removed: ${file}`, e));
    }
  }
  return listImages(roomId);
}

/** New order of all of the room's photos; the first one is the cover. */
export async function reorderRoomImages(user: AuthUser, roomId: number, imageIds: number[]) {
  await managedRoom(user, roomId);
  const current = await listImages(roomId);
  const want = new Set(imageIds);
  const valid =
    want.size === imageIds.length && imageIds.length === current.length && current.every((i) => want.has(i.id));
  if (!valid) throw new HttpError(400, 'INVALID_ORDER', 'Danh sách ảnh không khớp với ảnh của phòng');
  await prisma.$transaction(
    imageIds.map((id, sortOrder) => prisma.roomImage.update({ where: { id }, data: { sortOrder } })),
  );
  return listImages(roomId);
}
