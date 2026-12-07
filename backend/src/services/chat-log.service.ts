import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { notFound } from '../utils/http-error';
import { pageArgs, pageMeta } from '../utils/pagination';
import type { CreateChatLogInput, ListChatLogsQuery } from '../validators/internal.validator';

export async function createChatLog(input: CreateChatLogInput) {
  return prisma.chatLog.create({
    data: { ...input, toolsCalled: input.toolsCalled as Prisma.InputJsonValue },
    select: { id: true },
  });
}

export async function setFeedback(id: number, feedback: 1 | -1) {
  const { count } = await prisma.chatLog.updateMany({ where: { id }, data: { feedback } });
  if (!count) throw notFound('Không tìm thấy log hội thoại');
  return { id, feedback };
}

export async function listChatLogs(q: ListChatLogsQuery) {
  const where: Prisma.ChatLogWhereInput = {
    ...(q.feedback != null ? { feedback: q.feedback } : {}),
    ...(q.intent ? { intent: q.intent } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.chatLog.findMany({ where, orderBy: { id: 'desc' }, ...pageArgs(q) }),
    prisma.chatLog.count({ where }),
  ]);
  return { data: items, meta: pageMeta(q, total) };
}
