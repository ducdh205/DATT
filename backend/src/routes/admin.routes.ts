import { Router } from 'express';
import { adminController } from '../controllers/admin.controller';
import * as internal from '../controllers/internal.controller';
import { reindexAll } from '../controllers/knowledge-doc.controller';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import type { Notifier } from '../services/notifier.service';
import { idParams } from '../utils/pagination';
import { listAdminBookingsQuery, listAdminHomestaysQuery, listAdminReviewsQuery, listUsersQuery, requiredReasonSchema } from '../validators/admin.validator';
import { listChatLogsQuery } from '../validators/internal.validator';

/** /api/v1/admin */
export function adminRoutes(notifier: Notifier): Router {
  const r = Router();
  const c = adminController(notifier);
  r.use(requireAuth, requireRole('admin'));
  r.get('/chat-logs', validate({ query: listChatLogsQuery }), internal.listChatLogs);
  r.post('/reindex', reindexAll);

  r.get('/stats', c.stats);
  r.get('/users', validate({ query: listUsersQuery }), c.listUsers);
  r.post('/users/:id/lock', validate({ params: idParams, body: requiredReasonSchema }), c.lockUser);
  r.post('/users/:id/unlock', validate({ params: idParams }), c.unlockUser);

  r.get('/homestays', validate({ query: listAdminHomestaysQuery }), c.listHomestays);
  r.post('/homestays/:id/hide', validate({ params: idParams, body: requiredReasonSchema }), c.hideHomestay);
  r.post('/homestays/:id/unhide', validate({ params: idParams }), c.unhideHomestay);

  r.get('/bookings', validate({ query: listAdminBookingsQuery }), c.listBookings);
  r.get('/bookings/:id', validate({ params: idParams }), c.getBooking);
  r.post('/bookings/:id/cancel', validate({ params: idParams, body: requiredReasonSchema }), c.cancelBooking);

  r.get('/reviews', validate({ query: listAdminReviewsQuery }), c.listReviews);
  r.post('/reviews/:id/hide', validate({ params: idParams, body: requiredReasonSchema }), c.hideReview);
  r.post('/reviews/:id/unhide', validate({ params: idParams }), c.unhideReview);
  return r;
}
