import { z } from 'zod';

type Page = { page: number; limit: number };

/** Hai tham số phân trang, ghép vào schema query của mọi API danh sách. */
export const paginationShape = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
};

/** Đổi { page, limit } thành { skip, take } của Prisma. */
export function pageArgs({ page, limit }: Page) {
  return { skip: (page - 1) * limit, take: limit };
}

/** Phần `meta` trả về kèm danh sách. */
export function pageMeta({ page, limit }: Page, total: number) {
  return { page, limit, total };
}

export const idParams = z.object({ id: z.coerce.number().int().positive() });
