import { clearLoginAttemptStateForTests } from '../../src/auth/login-attempts-memory.store';
import { prismaTestClient } from '../helpers/prisma-test-client';
import { cleanTestDb } from '../helpers/db-cleanup';
import { assertIntegrationDatabase } from './assert-integration-database';
import { verifyDisposableConnections } from '../helpers/verify-disposable-connection';

let cleanupAllowed = false;

beforeAll(async () => {
  const target = assertIntegrationDatabase();
  await verifyDisposableConnections(target, [
    process.env.DATABASE_URL!,
    process.env.DATABASE_DIRECT_URL!,
    process.env.DATABASE_URL_TEST!,
  ]);
  await prismaTestClient.$connect();
  cleanupAllowed = true;
  await cleanTestDb(prismaTestClient);
});

beforeEach(async () => {
  if (!cleanupAllowed)
    throw new Error('La base de integración no fue verificada.');
  clearLoginAttemptStateForTests();
  await cleanTestDb(prismaTestClient);
});

afterAll(async () => {
  try {
    if (cleanupAllowed) await cleanTestDb(prismaTestClient);
  } finally {
    await prismaTestClient.$disconnect();
  }
});
