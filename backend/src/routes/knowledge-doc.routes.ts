import { Router } from 'express';
import { knowledgeDocController } from '../controllers/knowledge-doc.controller';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import type { Notifier } from '../services/notifier.service';
import { idParams } from '../utils/pagination';
import {
  createKnowledgeDocSchema,
  listKnowledgeDocsQuery,
  updateKnowledgeDocSchema,
} from '../validators/knowledge-doc.validator';

/** /api/v1/knowledge-docs — admin only. */
export function knowledgeDocRoutes(notifier: Notifier): Router {
  const r = Router();
  const c = knowledgeDocController(notifier);
  r.use(requireAuth, requireRole('admin'));
  r.get('/', validate({ query: listKnowledgeDocsQuery }), c.list);
  r.get('/:id', validate({ params: idParams }), c.get);
  r.post('/', validate({ body: createKnowledgeDocSchema }), c.create);
  r.patch('/:id', validate({ params: idParams, body: updateKnowledgeDocSchema }), c.update);
  r.delete('/:id', validate({ params: idParams }), c.remove);
  return r;
}
