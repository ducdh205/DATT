import type { Role, User } from '@prisma/client';

export type { Role, User };

/** What the API ever returns about a user: everything except the password hash. */
export type PublicUser = Omit<User, 'passwordHash'>;

/** Identity attached to an authenticated request (from the JWT, re-checked in the DB). */
export type AuthUser = { id: number; role: Role };

export function toPublicUser(u: User): PublicUser {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { passwordHash, ...rest } = u;
  return rest;
}
