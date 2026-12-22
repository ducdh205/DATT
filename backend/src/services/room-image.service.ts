import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { config } from '../config';
import { prisma } from '../config/prisma';
import type { AuthUser } from '../models/user.model';
import { HttpError, notFound } from '../utils/http-error';
import { sniffImageType } from '../utils/image-type';
import { findManagedRoom } from './room.service';

export const MAX_IMAGES_PER_ROOM = 20;
export const UPLOAD_PREFIX = '/uploads/';

const listImages = (roomId: number) =>
  prisma.roomImage.findMany({
    where: { roomId },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    select: { id: true, url: true, sortOrder: true },
  });

/** Đuôi file theo nội dung thật của ảnh, báo lỗi nếu không phải ảnh được hỗ trợ. */
function imageExtension(file: Buffer): string {
  const extension = sniffImageType(file);
  if (!extension) throw new HttpError(400, 'INVALID_IMAGE', 'Chỉ nhận ảnh JPG, PNG hoặc WebP');
  return extension;
}

/** Thêm ảnh vào cuối danh sách ảnh của phòng. Kiểm tra hết các file rồi mới ghi, để không lưu dở dang. */
export async function addRoomImages(user: AuthUser, roomId: number, files: { buffer: Buffer }[]) {
  await findManagedRoom(user, roomId);
  if (files.length === 0) throw new HttpError(400, 'NO_FILES', 'Chưa chọn ảnh nào');
  const newImages = files.map(({ buffer }) => ({
    buffer,
    fileName: `${crypto.randomUUID()}.${imageExtension(buffer)}`,
  }));

  const currentImages = await listImages(roomId);
  if (currentImages.length + files.length > MAX_IMAGES_PER_ROOM) {
    throw new HttpError(400, 'TOO_MANY_IMAGES', `Mỗi phòng tối đa ${MAX_IMAGES_PER_ROOM} ảnh`);
  }

  const folder = path.join(config.uploadDir, 'rooms', String(roomId));
  await fs.mkdir(folder, { recursive: true });
  const lastImage = currentImages.at(-1);
  let sortOrder = lastImage ? lastImage.sortOrder + 1 : 0;
  for (const { buffer, fileName } of newImages) {
    await fs.writeFile(path.join(folder, fileName), buffer);
    const url = `${UPLOAD_PREFIX}rooms/${roomId}/${fileName}`;
    await prisma.roomImage.create({ data: { roomId, url, sortOrder } });
    sortOrder++;
  }
  return listImages(roomId);
}

/** Xóa file ảnh đã tải lên. Xóa không được thì chỉ ghi log, vì ảnh đã mất khỏi database rồi. */
async function deleteUploadedFile(url: string) {
  if (!url.startsWith(UPLOAD_PREFIX)) return; // ảnh mẫu trên mạng, không có file ở máy mình
  const file = path.join(config.uploadDir, url.slice(UPLOAD_PREFIX.length));
  // Chỉ xóa file nằm trong thư mục upload, phòng khi url chứa "../".
  if (!file.startsWith(config.uploadDir + path.sep)) return;
  try {
    await fs.unlink(file);
  } catch (error) {
    console.warn(`room image file not removed: ${file}`, error);
  }
}

export async function deleteRoomImage(user: AuthUser, roomId: number, imageId: number) {
  await findManagedRoom(user, roomId);
  const image = await prisma.roomImage.findFirst({ where: { id: imageId, roomId } });
  if (!image) throw notFound('Không tìm thấy ảnh');
  await prisma.roomImage.delete({ where: { id: imageId } });
  await deleteUploadedFile(image.url);
  return listImages(roomId);
}

/** Lưu thứ tự ảnh mới, ảnh đầu tiên là ảnh bìa. `imageIds` phải có đủ mọi ảnh của phòng, mỗi ảnh một lần. */
export async function reorderRoomImages(user: AuthUser, roomId: number, imageIds: number[]) {
  await findManagedRoom(user, roomId);
  const currentImages = await listImages(roomId);
  const hasEveryImage = currentImages.every((image) => imageIds.includes(image.id));
  if (!hasEveryImage || imageIds.length !== currentImages.length) {
    throw new HttpError(400, 'INVALID_ORDER', 'Danh sách ảnh không khớp với ảnh của phòng');
  }
  await prisma.$transaction(
    imageIds.map((id, sortOrder) => prisma.roomImage.update({ where: { id }, data: { sortOrder } })),
  );
  return listImages(roomId);
}
