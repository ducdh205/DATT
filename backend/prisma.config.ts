import path from 'node:path';
import dotenv from 'dotenv';
import { defineConfig } from 'prisma/config';

// With a config file Prisma no longer auto-loads .env; the monorepo keeps one at the repo root.
// Already-set variables win (tests point DATABASE_URL at the test DB).
dotenv.config({ path: path.resolve(__dirname, '../.env') });

export default defineConfig({
  schema: path.join('src', 'models', 'schema.prisma'),
  migrations: {
    path: path.join('src', 'migrations'),
    // `prisma db seed [-- <dataDir>]` → load data/generated (or the given dir) into MySQL
    seed: 'tsx src/models/seed.ts',
  },
});
