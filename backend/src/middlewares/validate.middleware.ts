import type { RequestHandler } from 'express';
import type { ZodSchema } from 'zod';
import { HttpError } from '../utils/http-error';
import { describeIssue, vietnameseErrorMap } from '../utils/vietnamese-errors';

type Schemas = { body?: ZodSchema; query?: ZodSchema; params?: ZodSchema };

/**
 * Kiểm tra dữ liệu gửi lên theo schema zod. Đúng thì thay bằng dữ liệu đã đổi kiểu ('12' → 12, bỏ trường thừa),
 * sai thì trả 400 VALIDATION_ERROR kèm tên trường bị sai.
 */
export function validate(schemas: Schemas): RequestHandler {
  return (req, _res, next) => {
    for (const part of ['params', 'query', 'body'] as const) {
      const schema = schemas[part];
      if (!schema) continue;

      const result = schema.safeParse(req[part], { errorMap: vietnameseErrorMap });
      if (!result.success) {
        return next(new HttpError(400, 'VALIDATION_ERROR', result.error.issues.map(describeIssue).join('; ')));
      }
      req[part] = result.data;
    }
    next();
  };
}
