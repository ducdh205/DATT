import { accountLocked } from '../utils/account';
import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { type PublicUser, toPublicUser } from '../models/user.model';
import { HttpError } from '../utils/http-error';
import { signToken } from '../utils/jwt';
import type { LoginInput, RegisterInput } from '../validators/auth.validator';

const emailTaken = () => new HttpError(409, 'EMAIL_TAKEN', 'Email đã được sử dụng');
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
  } catch (e) {
    // Two concurrent registrations with the same email: the unique index decides.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw emailTaken();
    throw e;
  }
}

export async function login(input: LoginInput) {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) throw invalidCredentials();
  if (user.status === 'locked') throw accountLocked(user.lockedReason);
  return { user: toPublicUser(user), token: signToken(user) };
}

export async function me(userId: number): Promise<PublicUser> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return toPublicUser(user);
}
