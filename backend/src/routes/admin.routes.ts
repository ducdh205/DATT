import { Router } from 'express';
import * as internal from '../controllers/internal.controller';
import { reindexAll } from '../controllers/knowledge-doc.controller';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { listChatLogsQuery } from '../validators/internal.validator';

/** /api/v1/admin */
export function adminRoutes(): Router {
  const r = Router();
  r.use(requireAuth, requireRole('admin'));
  r.get('/chat-logs', validate({ query: listChatLogsQuery }), internal.listChatLogs);
  r.post('/reindex', reindexAll);
  return r;
}
