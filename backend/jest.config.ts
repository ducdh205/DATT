import type { Config } from 'jest';

const config: Config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  // Runs once per `jest` invocation: points DATABASE_URL at the test DB and resets its schema.
  globalSetup: '<rootDir>/tests/setup.ts',
  // Runs in every test file's context: same env switch, so Prisma connects to the test DB.
  setupFiles: ['<rootDir>/tests/env.ts'],
  testTimeout: 30000,
};

export default config;
