import * as chatLogService from '../services/chat-log.service';
import { fetchSourceDocs } from '../services/doc-builder.service';
import * as knowledgeDocService from '../services/knowledge-doc.service';
import { asyncHandler, getId, getQuery } from '../utils/request';
import type { InternalDocsQuery, ListChatLogsQuery, ThreadLogsQuery } from '../validators/internal.validator';

export const docs = asyncHandler(async (req, res) => {
  res.json({ data: await fetchSourceDocs(getQuery<InternalDocsQuery>(req)) });
});

export const markIndexed = asyncHandler(async (req, res) => {
  res.json({ data: { updated: await knowledgeDocService.markIndexed(req.body.docIds) } });
});

export const createChatLog = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await chatLogService.createChatLog(req.body) });
});

export const listThreadLogs = asyncHandler(async (req, res) => {
  res.json({ data: await chatLogService.listThreadLogs(getQuery<ThreadLogsQuery>(req).threadId) });
});

export const setFeedback = asyncHandler(async (req, res) => {
  res.json({ data: await chatLogService.setFeedback(getId(req), req.body.feedback) });
});

export const listChatLogs = asyncHandler(async (req, res) => {
  res.json(await chatLogService.listChatLogs(getQuery<ListChatLogsQuery>(req)));
});
