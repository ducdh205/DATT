import { z } from 'zod';

export const paginationShape = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
};

export function pageArgs(p: { page: number; limit: number }) {
  return { skip: (p.page - 1) * p.limit, take: p.limit };
}

export function pageMeta(p: { page: number; limit: number }, total: number) {
  return { page: p.page, limit: p.limit, total };
}

export const idParams = z.object({ id: z.coerce.number().int().positive() });
