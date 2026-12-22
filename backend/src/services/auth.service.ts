import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma';
import { type PublicUser, toPublicUser } from '../models/user.model';
import { accountLocked } from '../utils/account';
import { HttpError } from '../utils/http-error';
import { signToken } from '../utils/jwt';
import { isUniqueViolation } from '../utils/prisma-error';
import type { LoginInput, RegisterInput } from '../validators/auth.validator';

const emailTaken = () => new HttpError(409, 'EMAIL_TAKEN', 'Email đã được sử dụng');
// Không nói rõ sai email hay sai mật khẩu, để người lạ không dò được email nào đã đăng ký.
const invalidCredentials = () => new HttpError(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng');

export async function register(input: RegisterInput) {
  if (await prisma.user.findUnique({ where: { email: input.email } })) throw emailTaken();
  try {
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        phone: input.phone,
        role: input.role,
        passwordHash: await bcrypt.hash(input.password, 10),
      },
    });
    return { user: toPublicUser(user), token: signToken(user) };
  } catch (error) {
    // Hai người đăng ký cùng email cùng lúc: cả hai qua được bước kiểm tra trên, cột unique chặn người đến sau.
    if (isUniqueViolation(error)) throw emailTaken();
    throw error;
  }
}

export async function login(input: LoginInput) {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user) throw invalidCredentials();
  const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);
  if (!passwordMatches) throw invalidCredentials();
  if (user.status === 'locked') throw accountLocked(user.lockedReason);
  return { user: toPublicUser(user), token: signToken(user) };
}

export async function me(userId: number): Promise<PublicUser> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return toPublicUser(user);
}
