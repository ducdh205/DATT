import { Router } from 'express';
import * as auth from '../controllers/auth.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { loginSchema, registerSchema } from '../validators/auth.validator';

/** /api/v1/auth */
export function authRoutes(): Router {
  const r = Router();
  r.post('/register', validate({ body: registerSchema }), auth.register);
  r.post('/login', validate({ body: loginSchema }), auth.login);
  r.get('/me', requireAuth, auth.me);
  return r;
}
