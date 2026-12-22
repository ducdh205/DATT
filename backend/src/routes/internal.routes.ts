import { Router } from 'express';
import * as internal from '../controllers/internal.controller';
import { requireServiceKey } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { idParams } from '../utils/pagination';
import { createChatLogSchema, feedbackSchema, internalDocsQuery, markIndexedSchema } from '../validators/internal.validator';

/** /internal — service-to-service calls from ai-service, authenticated by X-Service-Key. */
export function internalRoutes(): Router {
  const r = Router();
  r.use(requireServiceKey);
  r.get('/docs', validate({ query: internalDocsQuery }), internal.docs);
  r.post('/docs/indexed', validate({ body: markIndexedSchema }), internal.markIndexed);
  r.post('/chat-logs', validate({ body: createChatLogSchema }), internal.createChatLog);
  r.patch('/chat-logs/:id/feedback', validate({ params: idParams, body: feedbackSchema }), internal.setFeedback);
  return r;
}
