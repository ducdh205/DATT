import { HttpError } from './http-error';

/** Lỗi 403 khi tài khoản bị khóa: dùng lúc đăng nhập và ở mọi request cần đăng nhập. */
export const accountLocked = (reason: string | null) =>
  new HttpError(403, 'ACCOUNT_LOCKED', `Tài khoản đã bị khóa: ${reason ?? ''}`);
