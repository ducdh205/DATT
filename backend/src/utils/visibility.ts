import type { HomestayStatus, Prisma, UserStatus } from '@prisma/client';

/**
 * Homestay mà khách (và trợ lý AI) được thấy: đã đăng, không bị admin ẩn, chủ nhà không bị khóa.
 * Chủ nhà và admin vẫn xem được homestay chưa công khai nhờ `canManage`.
 */
export const PUBLIC_HOMESTAY_WHERE = {
  status: 'published',
  adminHiddenAt: null,
  host: { status: 'active' },
} satisfies Prisma.HomestayWhereInput;

/** Thêm vào `select`/`include` của homestay để có đủ dữ liệu gọi isPublicHomestay. */
export const HOST_STATUS_SELECT = { host: { select: { status: true } } } as const;

type HomestayVisibility = { status: HomestayStatus; adminHiddenAt: Date | null; host: { status: UserStatus } };

/** Cùng quy tắc với PUBLIC_HOMESTAY_WHERE, dùng khi đã đọc homestay ra rồi. */
export function isPublicHomestay(homestay: HomestayVisibility): boolean {
  return homestay.status === 'published' && homestay.adminHiddenAt === null && homestay.host.status === 'active';
}

/** Đánh giá không bị admin ẩn. */
export const VISIBLE_REVIEW_WHERE = { hiddenAt: null } satisfies Prisma.ReviewWhereInput;
