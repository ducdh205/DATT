import { Router } from 'express';
import * as knowledgeDoc from '../controllers/knowledge-doc.controller';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { idParams } from '../utils/pagination';
import {
  createKnowledgeDocSchema,
  listKnowledgeDocsQuery,
  updateKnowledgeDocSchema,
} from '../validators/knowledge-doc.validator';

/** /api/v1/knowledge-docs — admin only. */
export function knowledgeDocRoutes(): Router {
  const router = Router();
  router.use(requireAuth, requireRole('admin'));
  router.get('/', validate({ query: listKnowledgeDocsQuery }), knowledgeDoc.list);
  router.get('/:id', validate({ params: idParams }), knowledgeDoc.get);
  router.post('/', validate({ body: createKnowledgeDocSchema }), knowledgeDoc.create);
  router.patch('/:id', validate({ params: idParams, body: updateKnowledgeDocSchema }), knowledgeDoc.update);
  router.delete('/:id', validate({ params: idParams }), knowledgeDoc.remove);
  return router;
}
