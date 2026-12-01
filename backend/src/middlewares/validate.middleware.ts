import type { RequestHandler } from 'express';
import type { ZodSchema } from 'zod';
import { HttpError } from '../utils/http-error';

type Schemas = { body?: ZodSchema; query?: ZodSchema; params?: ZodSchema };

/** Validate and replace req.body / req.query / req.params with the parsed values; 400 VALIDATION_ERROR on failure. */
export function validate(schemas: Schemas): RequestHandler {
  return (req, _res, next) => {
    for (const part of ['params', 'query', 'body'] as const) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part]);
      if (!result.success) {
        const msg = result.error.issues
          .map((i) => `${[part, ...i.path].join('.')}: ${i.message}`)
          .join('; ');
        return next(new HttpError(400, 'VALIDATION_ERROR', msg));
      }
      // req.query is a getter in Express 5 but a plain property in Express 4.
      (req as unknown as Record<string, unknown>)[part] = result.data;
    }
    next();
  };
}
