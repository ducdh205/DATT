import * as knowledgeDocService from '../services/knowledge-doc.service';
import { asyncHandler, getId, getQuery } from '../utils/request';
import type { ListKnowledgeDocsQuery } from '../validators/knowledge-doc.validator';

export const list = asyncHandler(async (req, res) => {
  res.json(await knowledgeDocService.listKnowledgeDocs(getQuery<ListKnowledgeDocsQuery>(req)));
});

export const get = asyncHandler(async (req, res) => {
  res.json({ data: await knowledgeDocService.getKnowledgeDoc(getId(req)) });
});

export const create = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await knowledgeDocService.createKnowledgeDoc(req.body) });
});

export const update = asyncHandler(async (req, res) => {
  res.json({ data: await knowledgeDocService.updateKnowledgeDoc(getId(req), req.body) });
});

export const remove = asyncHandler(async (req, res) => {
  res.json({ data: await knowledgeDocService.deleteKnowledgeDoc(getId(req)) });
});

/** POST /admin/reindex */
export const reindexAll = asyncHandler(async (_req, res) => {
  res.status(202).json({ data: await knowledgeDocService.triggerFullReindex() });
});
