import { ah } from '../utils/async-handler';
import * as chatLogService from '../services/chat-log.service';
import { fetchSourceDocs } from '../services/doc-builder.service';
import { markIndexed as markDocsIndexed } from '../services/knowledge-doc.service';

export const docs = ah(async (req, res) => {
  const { homestayId, docIds } = req.query as unknown as { homestayId?: number; docIds?: string[] };
  res.json({ data: await fetchSourceDocs({ homestayId, docIds }) });
});

export const markIndexed = ah(async (req, res) => {
  res.json({ data: { updated: await markDocsIndexed(req.body.docIds) } });
});

export const createChatLog = ah(async (req, res) => {
  res.status(201).json({ data: await chatLogService.createChatLog(req.body) });
});

export const setFeedback = ah(async (req, res) => {
  res.json({ data: await chatLogService.setFeedback(Number(req.params.id), req.body.feedback) });
});

export const listChatLogs = ah(async (req, res) => {
  res.json(await chatLogService.listChatLogs(req.query as never));
});
