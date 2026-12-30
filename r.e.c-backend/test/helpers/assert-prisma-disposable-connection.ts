import { Prisma, type PrismaClient } from '@prisma/client';
import {
  assertConnectedDatabaseTarget,
  DATABASE_IDENTITY_SQL,
  type ConnectedDatabase,
  type DisposableDatabaseTarget,
} from './disposable-database';

export async function assertPrismaDisposableConnection(
  prisma: PrismaClient | Prisma.TransactionClient,
  target: DisposableDatabaseTarget,
): Promise<void> {
  // The statement is a fixed internal constant, never supplied by a caller.
  const rows = await prisma.$queryRaw<ConnectedDatabase[]>(
    Prisma.raw(DATABASE_IDENTITY_SQL),
  );
  assertConnectedDatabaseTarget(target, rows[0]);
}
