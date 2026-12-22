import { Router } from 'express';
import * as admin from '../controllers/admin.controller';
import * as internal from '../controllers/internal.controller';
import { reindexAll } from '../controllers/knowledge-doc.controller';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { idParams } from '../utils/pagination';
import { listAdminBookingsQuery, listAdminHomestaysQuery, listAdminReviewsQuery, listUsersQuery, requiredReasonSchema } from '../validators/admin.validator';
import { listChatLogsQuery } from '../validators/internal.validator';

/** /api/v1/admin */
export function adminRoutes(): Router {
  const router = Router();
  router.use(requireAuth, requireRole('admin'));
  router.get('/chat-logs', validate({ query: listChatLogsQuery }), internal.listChatLogs);
  router.post('/reindex', reindexAll);

  router.get('/stats', admin.stats);
  router.get('/users', validate({ query: listUsersQuery }), admin.listUsers);
  router.post('/users/:id/lock', validate({ params: idParams, body: requiredReasonSchema }), admin.lockUser);
  router.post('/users/:id/unlock', validate({ params: idParams }), admin.unlockUser);
  router.post('/users/:id/reset-password', validate({ params: idParams }), admin.resetPassword);

  router.get('/homestays', validate({ query: listAdminHomestaysQuery }), admin.listHomestays);
  router.post('/homestays/:id/hide', validate({ params: idParams, body: requiredReasonSchema }), admin.hideHomestay);
  router.post('/homestays/:id/unhide', validate({ params: idParams }), admin.unhideHomestay);

  router.get('/bookings', validate({ query: listAdminBookingsQuery }), admin.listBookings);
  router.get('/bookings/:id', validate({ params: idParams }), admin.getBooking);
  router.post('/bookings/:id/cancel', validate({ params: idParams, body: requiredReasonSchema }), admin.cancelBooking);

  router.get('/reviews', validate({ query: listAdminReviewsQuery }), admin.listReviews);
  router.post('/reviews/:id/hide', validate({ params: idParams, body: requiredReasonSchema }), admin.hideReview);
  router.post('/reviews/:id/unhide', validate({ params: idParams }), admin.unhideReview);
  return router;
}
