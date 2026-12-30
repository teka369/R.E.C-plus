/**
 * Prisma 7 no carga `.env` ni acepta `new PrismaClient()` sin un driver adapter.
 * Los scripts de mantenimiento (CommonJS) pasan por aquí.
 */
const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');

function createPrismaClient(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) {
    throw new Error('DATABASE_URL is required to create PrismaClient');
  }
  const adapter = new PrismaPg({
    connectionString,
    connectionTimeoutMillis: 5_000,
  });
  return new PrismaClient({ adapter });
}

module.exports = { createPrismaClient };
