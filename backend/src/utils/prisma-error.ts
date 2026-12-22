import { Prisma } from '@prisma/client';

/** MySQL từ chối ghi vì trùng giá trị ở cột unique (mã lỗi P2002 của Prisma). */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
