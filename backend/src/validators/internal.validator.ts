import { z } from 'zod';
import { paginationShape } from '../utils/pagination';

export const internalDocsQuery = z.object({
  homestayId: z.coerce.number().int().positive().optional(),
  docIds: z
    .string()
    .optional()
    .transform((s) => (s ? s.split(',').map((d) => d.trim()).filter(Boolean) : undefined)),
});

/** Doc ids as in the /internal/docs feed; only knowledge docs ("kb:<id>") keep an index time, the rest are ignored. */
export const markIndexedSchema = z.object({ docIds: z.array(z.string().max(100)).max(10_000) });

const optionalInt = z.number().int().min(0).nullable().optional();

export const createChatLogSchema = z.object({
  threadId: z.string().trim().min(1).max(191),
  userId: z.number().int().positive().nullable().optional(),
  role: z.string().trim().min(1).max(20),
  intent: z.string().trim().min(1).max(50),
  userMessage: z.string().max(20_000),
  answer: z.string().max(50_000),
  toolsCalled: z.array(z.unknown()).max(50),
  latencyMs: z.number().int().min(0),
  firstTokenMs: optionalInt,
  tokensIn: optionalInt,
  tokensOut: optionalInt,
  cached: z.boolean().default(false),
  feedback: z.union([z.literal(1), z.literal(-1)]).nullable().optional(),
});

export const feedbackSchema = z.object({ feedback: z.union([z.literal(1), z.literal(-1)]) });

export const listChatLogsQuery = z.object({
  feedback: z.coerce.number().pipe(z.union([z.literal(1), z.literal(-1)])).optional(),
  intent: z.string().trim().min(1).max(50).optional(),
  ...paginationShape,
});

export type CreateChatLogInput = z.infer<typeof createChatLogSchema>;
export type ListChatLogsQuery = z.infer<typeof listChatLogsQuery>;
export type InternalDocsQuery = z.infer<typeof internalDocsQuery>;
