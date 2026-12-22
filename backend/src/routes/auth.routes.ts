import { Router } from 'express';
import * as auth from '../controllers/auth.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { changePasswordSchema, forgotPasswordSchema, loginSchema, registerSchema, updateMeSchema } from '../validators/auth.validator';

/** /api/v1/auth */
export function authRoutes(): Router {
  const router = Router();
  router.post('/register', validate({ body: registerSchema }), auth.register);
  router.post('/login', validate({ body: loginSchema }), auth.login);
  router.post('/forgot-password', validate({ body: forgotPasswordSchema }), auth.forgotPassword);
  router.get('/me', requireAuth, auth.me);
  router.patch('/me', requireAuth, validate({ body: updateMeSchema }), auth.updateMe);
  router.post('/change-password', requireAuth, validate({ body: changePasswordSchema }), auth.changePassword);
  return router;
}
