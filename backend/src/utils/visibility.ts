import type { HomestayStatus, Prisma, UserStatus } from '@prisma/client';

/**
 * What the public (search, detail pages, booking, AI assistant) may see: published, not hidden by an
 * admin, and the host's account not locked. The owner and admins bypass this through `canManage`.
 */
export const PUBLIC_HOMESTAY_WHERE = {
  status: 'published',
  adminHiddenAt: null,
  host: { status: 'active' },
} satisfies Prisma.HomestayWhereInput;

/** Select this on a homestay to call `isPublicHomestay`. */
export const HOST_STATUS_SELECT = { host: { select: { status: true } } } as const;

export function isPublicHomestay(h: { status: HomestayStatus; adminHiddenAt: Date | null; host: { status: UserStatus } }): boolean {
  return h.status === 'published' && h.adminHiddenAt === null && h.host.status === 'active';
}

/** Reviews an admin has not hidden. */
export const VISIBLE_REVIEW_WHERE = { hiddenAt: null } satisfies Prisma.ReviewWhereInput;
