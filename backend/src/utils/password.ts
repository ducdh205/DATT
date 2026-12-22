import crypto from 'crypto';
import bcrypt from 'bcryptjs';

export const hashPassword = (password: string) => bcrypt.hash(password, 10);

// Bỏ các ký tự dễ nhầm (0/O, 1/l/I) vì admin sẽ đọc mật khẩu này qua điện thoại.
const EASY_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';

export function newTemporaryPassword(): string {
  let password = '';
  for (let i = 0; i < 10; i++) password += EASY_CHARS[crypto.randomInt(EASY_CHARS.length)];
  return password;
}
