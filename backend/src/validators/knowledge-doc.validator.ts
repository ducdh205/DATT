import { z } from 'zod';
import { KNOWLEDGE_DOC_TYPES } from '../models/source-doc.model';
import { paginationShape } from '../utils/pagination';

export const createKnowledgeDocSchema = z.object({
  title: z.string().trim().min(1).max(512),
  docType: z.enum(KNOWLEDGE_DOC_TYPES),
  content: z.string().trim().min(1).max(200_000),
  province: z.string().trim().max(100).nullable().optional(),
  source: z.string().trim().min(1).max(2048),
});

export const updateKnowledgeDocSchema = createKnowledgeDocSchema.partial();

export const listKnowledgeDocsQuery = z.object({
  docType: z.enum(KNOWLEDGE_DOC_TYPES).optional(),
  province: z.string().trim().min(1).optional(),
  q: z.string().trim().min(1).max(100).optional(),
  ...paginationShape,
  // The admin page lists every doc at once (no paging UI), so allow a larger page here.
  limit: z.coerce.number().int().min(1).max(200).default(10),
});

export type CreateKnowledgeDocInput = z.infer<typeof createKnowledgeDocSchema>;
export type UpdateKnowledgeDocInput = z.infer<typeof updateKnowledgeDocSchema>;
export type ListKnowledgeDocsQuery = z.infer<typeof listKnowledgeDocsQuery>;
