import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { notFound } from '../utils/http-error';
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
  const doc = await prisma.knowledgeDoc.update({ where: { id }, data: input });
  notifier.syncDocs([docId(id)]);
  return doc;
}

export async function deleteKnowledgeDoc(id: number, notifier: Notifier) {
  await getKnowledgeDoc(id);
  await prisma.knowledgeDoc.delete({ where: { id } });
  notifier.syncDocs([docId(id)], true);
  return { id, deleted: true };
}
