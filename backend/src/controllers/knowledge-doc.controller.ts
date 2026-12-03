import { ah } from '../utils/async-handler';
import type { Notifier } from '../services/notifier.service';
import * as kbService from '../services/knowledge-doc.service';

export function knowledgeDocController(notifier: Notifier) {
  return {
    list: ah(async (req, res) => {
      res.json(await kbService.listKnowledgeDocs(req.query as never));
    }),
    get: ah(async (req, res) => {
      res.json({ data: await kbService.getKnowledgeDoc(Number(req.params.id)) });
    }),
    create: ah(async (req, res) => {
      res.status(201).json({ data: await kbService.createKnowledgeDoc(req.body, notifier) });
    }),
    update: ah(async (req, res) => {
      res.json({ data: await kbService.updateKnowledgeDoc(Number(req.params.id), req.body, notifier) });
    }),
    remove: ah(async (req, res) => {
      res.json({ data: await kbService.deleteKnowledgeDoc(Number(req.params.id), notifier) });
    }),
  };
}

/** POST /admin/reindex */
export const reindexAll = ah(async (_req, res) => {
  res.status(202).json({ data: await kbService.triggerFullReindex() });
});
