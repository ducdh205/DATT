import { Router } from 'express';
import type { Notifier } from '../services/notifier.service';
import { adminRoutes } from './admin.routes';
import { approvalRoutes } from './approval.routes';
import { knowledgeDocRoutes } from './knowledge-doc.routes';
import { authRoutes } from './auth.routes';
import { bookingRoutes, hostRoutes } from './booking.routes';
import { homestayRoutes } from './homestay.routes';
import { reviewRoutes, statsRoutes } from './review.routes';
import { roomRoutes } from './room.routes';

export type RouteDeps = { notifier: Notifier };

/** Everything under /api/v1. */
export function apiRoutes({ notifier }: RouteDeps): Router {
  const r = Router();
  r.use('/auth', authRoutes());
  r.use('/homestays', homestayRoutes(notifier));
  r.use('/rooms', roomRoutes(notifier));
  r.use('/bookings', bookingRoutes());
  r.use('/host', hostRoutes());
  r.use('/approvals', approvalRoutes(notifier));
  r.use('/knowledge-docs', knowledgeDocRoutes(notifier));
  r.use('/admin', adminRoutes(notifier));
  r.use('/reviews', reviewRoutes(notifier));
  r.use('/stats', statsRoutes());
  return r;
}
