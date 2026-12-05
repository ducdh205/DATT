import path from 'path';
import dotenv from 'dotenv';

// The monorepo keeps a single .env at the repo root. Existing env vars win (Docker, tests).
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var ${name}`);
  return v;
}

export const config = {
  get port(): number {
    return Number(process.env.PORT || 4000);
  },
  get jwtSecret(): string {
    return required('JWT_SECRET');
  },
  get serviceKey(): string {
    return required('SERVICE_KEY');
  },
  get aiServiceUrl(): string {
    return process.env.AI_SERVICE_URL || 'http://localhost:8000';
  },
  /** Where uploaded room photos are written; served at /uploads. A Docker volume in production. */
  get uploadDir(): string {
    return path.resolve(process.env.UPLOAD_DIR || path.resolve(__dirname, '../../uploads'));
  },
  jwtExpiresIn: '7d' as const,
};
