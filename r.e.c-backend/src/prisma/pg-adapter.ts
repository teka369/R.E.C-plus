import { PrismaPg } from '@prisma/adapter-pg';

const TEST_DATABASE_URL = 'postgresql://test@127.0.0.1:5432/recedu_test';

/** En tests unitarios no hay base de datos; el cliente solo se construye. */
export function resolvePrismaConnectionString(): string {
  const connectionString = process.env.DATABASE_URL;
  if (connectionString) return connectionString;
  if (process.env.NODE_ENV === 'test') return TEST_DATABASE_URL;
  throw new Error('DATABASE_URL is required to start Prisma');
}

/** Timeout de conexión alineado con el default de 5s de Prisma 6. `pg` usa 0. */
export function createPgAdapter(connectionString: string): PrismaPg {
  return new PrismaPg({
    connectionString,
    connectionTimeoutMillis: 5_000,
  });
}
