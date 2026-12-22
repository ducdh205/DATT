import { Router } from 'express';
import * as auth from '../controllers/auth.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { loginSchema, registerSchema } from '../validators/auth.validator';

/** /api/v1/auth */
export function authRoutes(): Router {
  const router = Router();
  router.post('/register', validate({ body: registerSchema }), auth.register);
  router.post('/login', validate({ body: loginSchema }), auth.login);
  router.get('/me', requireAuth, auth.me);
  return router;
}
