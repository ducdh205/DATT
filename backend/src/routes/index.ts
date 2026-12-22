import { Router } from 'express';
import { adminRoutes } from './admin.routes';
import { approvalRoutes } from './approval.routes';
import { knowledgeDocRoutes } from './knowledge-doc.routes';
import { authRoutes } from './auth.routes';
import { bookingRoutes, hostRoutes } from './booking.routes';
import { homestayRoutes } from './homestay.routes';
import { reviewRoutes, statsRoutes } from './review.routes';
import { roomRoutes } from './room.routes';

/** Everything under /api/v1. */
export function apiRoutes(): Router {
  const router = Router();
  router.use('/auth', authRoutes());
  router.use('/homestays', homestayRoutes());
  router.use('/rooms', roomRoutes());
  router.use('/bookings', bookingRoutes());
  router.use('/host', hostRoutes());
  router.use('/approvals', approvalRoutes());
  router.use('/knowledge-docs', knowledgeDocRoutes());
  router.use('/admin', adminRoutes());
  router.use('/reviews', reviewRoutes());
  router.use('/stats', statsRoutes());
  return router;
}
