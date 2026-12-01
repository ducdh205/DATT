import type { ApprovalRequest, ApprovalStatus, ApprovalType } from '@prisma/client';

export type { ApprovalRequest, ApprovalStatus, ApprovalType };

/** payload of a `late_cancellation` request. */
export type LateCancellationPayload = { bookingId: number; reason?: string };

/** payload of a `homestay_publish` request. */
export type HomestayPublishPayload = { homestayId: number };
