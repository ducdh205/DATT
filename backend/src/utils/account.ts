import { HttpError } from './http-error';

/** 403 for a locked account — at login (after the password check) and on every authenticated request. */
export const accountLocked = (reason: string | null) =>
  new HttpError(403, 'ACCOUNT_LOCKED', `Tài khoản đã bị khóa: ${reason ?? ''}`);
