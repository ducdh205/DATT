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

/** Các lượt chat của một cuộc trò chuyện, cũ trước: trợ lý cần để hiện lại nút đánh giá sau khi tải lại trang. */
export async function listThreadLogs(threadId: string) {
  return prisma.chatLog.findMany({ where: { threadId }, orderBy: { id: 'asc' }, select: { id: true, answer: true, feedback: true } });
}

export async function setFeedback(id: number, feedback: 1 | -1) {
  const { count } = await prisma.chatLog.updateMany({ where: { id }, data: { feedback } });
  if (count === 0) throw notFound('Không tìm thấy log hội thoại');
  return { id, feedback };
}

export async function listChatLogs(query: ListChatLogsQuery) {
  const where: Prisma.ChatLogWhereInput = { feedback: query.feedback, intent: query.intent, threadId: query.threadId };
  const [logs, total] = await Promise.all([
    prisma.chatLog.findMany({ where, orderBy: { id: 'desc' }, ...pageArgs(query) }),
    prisma.chatLog.count({ where }),
  ]);
  return { data: logs, meta: pageMeta(query, total) };
}
