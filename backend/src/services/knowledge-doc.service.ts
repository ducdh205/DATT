import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { config } from '../config';
import { HttpError, notFound } from '../utils/http-error';
import { pageArgs, pageMeta } from '../utils/pagination';
import { syncDocs } from './notifier.service';
import type {
  CreateKnowledgeDocInput,
  ListKnowledgeDocsQuery,
  UpdateKnowledgeDocInput,
} from '../validators/knowledge-doc.validator';

const docId = (id: number) => `kb:${id}`;

export async function listKnowledgeDocs(query: ListKnowledgeDocsQuery) {
  const where: Prisma.KnowledgeDocWhereInput = { docType: query.docType, province: query.province };
  if (query.q) where.OR = [{ title: { contains: query.q } }, { content: { contains: query.q } }];

  const [docs, total] = await Promise.all([
    prisma.knowledgeDoc.findMany({ where, orderBy: { id: 'desc' }, ...pageArgs(query) }),
    prisma.knowledgeDoc.count({ where }),
  ]);
  return { data: docs, meta: pageMeta(query, total) };
}

export async function getKnowledgeDoc(id: number) {
  const doc = await prisma.knowledgeDoc.findUnique({ where: { id } });
  if (!doc) throw notFound('Không tìm thấy tài liệu');
  return doc;
}

export async function createKnowledgeDoc(input: CreateKnowledgeDocInput) {
  const doc = await prisma.knowledgeDoc.create({ data: input });
  syncDocs([docId(doc.id)]);
  return doc;
}

export async function updateKnowledgeDoc(id: number, input: UpdateKnowledgeDocInput) {
  await getKnowledgeDoc(id);
  // indexedAt = null: nội dung mới chưa được ai-service cập nhật vào kho tìm kiếm
  const doc = await prisma.knowledgeDoc.update({ where: { id }, data: { ...input, indexedAt: null } });
  syncDocs([docId(id)]);
  return doc;
}

export async function deleteKnowledgeDoc(id: number) {
  await getKnowledgeDoc(id);
  await prisma.knowledgeDoc.delete({ where: { id } });
  syncDocs([docId(id)], true);
  return { id, deleted: true };
}

/**
 * ai-service báo những tài liệu đã đưa vào kho tìm kiếm. Chỉ tài liệu dạng "kb:12" có cột indexed_at.
 * Dùng SQL trực tiếp vì prisma.update sẽ đổi luôn updatedAt (trang admin hiện cột này là "sửa lúc ...").
 */
export async function markIndexed(docIds: string[]): Promise<number> {
  const ids = docIds.filter((id) => /^kb:\d+$/.test(id)).map((id) => Number(id.slice('kb:'.length)));
  if (ids.length === 0) return 0;
  return prisma.$executeRaw`UPDATE knowledge_docs SET indexed_at = ${new Date()} WHERE id IN (${Prisma.join(ids)})`;
}

/** Admin bấm "cập nhật toàn bộ". Khác với notifier, ở đây phải chờ ai-service trả lời để báo lỗi cho admin. */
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
