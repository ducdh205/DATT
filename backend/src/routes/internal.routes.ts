import { Router } from 'express';
import * as internal from '../controllers/internal.controller';
import { requireServiceKey } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { idParams } from '../utils/pagination';
import { createChatLogSchema, feedbackSchema, internalDocsQuery, markIndexedSchema, threadLogsQuery } from '../validators/internal.validator';

/** /internal — service-to-service calls from ai-service, authenticated by X-Service-Key. */
export function internalRoutes(): Router {
  const router = Router();
  router.use(requireServiceKey);
  router.get('/docs', validate({ query: internalDocsQuery }), internal.docs);
  router.post('/docs/indexed', validate({ body: markIndexedSchema }), internal.markIndexed);
  router.get('/chat-logs', validate({ query: threadLogsQuery }), internal.listThreadLogs);
  router.post('/chat-logs', validate({ body: createChatLogSchema }), internal.createChatLog);
  router.patch('/chat-logs/:id/feedback', validate({ params: idParams, body: feedbackSchema }), internal.setFeedback);
  return router;
}
