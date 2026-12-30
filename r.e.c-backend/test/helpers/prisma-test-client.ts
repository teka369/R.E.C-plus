import { PrismaClient } from '@prisma/client';
import { createPgAdapter } from '../../src/prisma/pg-adapter';
import { assertIntegrationDatabase } from '../integration/assert-integration-database';

assertIntegrationDatabase();

export const prismaTestClient = new PrismaClient({
  adapter: createPgAdapter(process.env.DATABASE_URL_TEST!),
});
