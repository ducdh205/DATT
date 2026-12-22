import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { config } from '../config';
import { HttpError, notFound } from '../utils/http-error';
import { pageArgs, pageMeta } from '../utils/pagination';
import type { Notifier } from './notifier.service';
import type {
  CreateKnowledgeDocInput,
  ListKnowledgeDocsQuery,
  UpdateKnowledgeDocInput,
} from '../validators/knowledge-doc.validator';

const docId = (id: number) => `kb:${id}`;

export async function listKnowledgeDocs(q: ListKnowledgeDocsQuery) {
  const where: Prisma.KnowledgeDocWhereInput = {
    ...(q.docType ? { docType: q.docType } : {}),
    ...(q.province ? { province: q.province } : {}),
    ...(q.q ? { OR: [{ title: { contains: q.q } }, { content: { contains: q.q } }] } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.knowledgeDoc.findMany({ where, orderBy: { id: 'desc' }, ...pageArgs(q) }),
    prisma.knowledgeDoc.count({ where }),
  ]);
  return { data: items, meta: pageMeta(q, total) };
}

export async function getKnowledgeDoc(id: number) {
  const doc = await prisma.knowledgeDoc.findUnique({ where: { id } });
  if (!doc) throw notFound('Không tìm thấy tài liệu');
  return doc;
}

export async function createKnowledgeDoc(input: CreateKnowledgeDocInput, notifier: Notifier) {
  const doc = await prisma.knowledgeDoc.create({ data: input });
  notifier.syncDocs([docId(doc.id)]);
  return doc;
}

export async function updateKnowledgeDoc(id: number, input: UpdateKnowledgeDocInput, notifier: Notifier) {
  await getKnowledgeDoc(id);
  const doc = await prisma.knowledgeDoc.update({ where: { id }, data: { ...input, indexedAt: null } }); // until ai-service re-indexes it
  notifier.syncDocs([docId(id)]);
  return doc;
}

export async function deleteKnowledgeDoc(id: number, notifier: Notifier) {
  await getKnowledgeDoc(id);
  await prisma.knowledgeDoc.delete({ where: { id } });
  notifier.syncDocs([docId(id)], true);
  return { id, deleted: true };
}

/** ai-service reports the docs it has indexed. Raw SQL so that `updatedAt` (shown as "sửa ...") stays untouched. */
export async function markIndexed(docIds: string[]): Promise<number> {
  const ids = docIds.flatMap((d) => (/^kb:\d+$/.test(d) ? [Number(d.slice(3))] : []));
  if (ids.length === 0) return 0;
  return prisma.$executeRaw`UPDATE knowledge_docs SET indexed_at = ${new Date()} WHERE id IN (${Prisma.join(ids)})`;
}

/**
 * Admin "re-index everything": POST {AI_SERVICE_URL}/ingest/full (ai-service answers 202 and rebuilds in the
 * background). Unlike the fire-and-forget notifier, the admin waits for the hand-off, so failures are surfaced.
 */
export async function triggerFullReindex(timeoutMs = 5000): Promise<{ status: string }> {
  let res: Response;
  try {
    res = await fetch(`${config.aiServiceUrl.replace(/\/$/, '')}/ingest/full`, {
      method: 'POST',
      headers: { 'X-Service-Key': config.serviceKey },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new HttpError(502, 'AI_UNAVAILABLE', 'Không kết nối được ai-service');
  }
  if (!res.ok) throw new HttpError(502, 'AI_UNAVAILABLE', `ai-service trả lỗi HTTP ${res.status}`);
  return { status: 'started' };
}
