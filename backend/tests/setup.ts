import { execSync } from 'child_process';
import path from 'path';

// Jest globalSetup: reset the test database schema once per run.
export default async function globalSetup(): Promise<void> {
  require('./env');
  execSync('npx prisma migrate reset --force --skip-seed --skip-generate', {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL_TEST },
    stdio: 'pipe',
  });
}
