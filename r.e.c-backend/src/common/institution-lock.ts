import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

/**
 * Serialize operations modifying school-wide invariants. The lock is scoped
 * to a single existing institution; ordinary FK inserts may still take
 * KEY SHARE locks. Call only inside a transaction with fresh snapshots.
 */
export async function lockInstitution(
  tx: Prisma.TransactionClient,
  institutionId: number,
  mode: 'exclusive' | 'shared' = 'exclusive',
) {
  // Session issuance only reads the institution and must exclude state
  // changes, but other sessions may take compatible shared locks.
  const clause =
    mode === 'shared' ? Prisma.sql`FOR SHARE` : Prisma.sql`FOR NO KEY UPDATE`;
  const [institution] = await tx.$queryRaw<
    {
      id: number;
      maxUsers: number;
      activa: boolean;
      authVersion: number;
      deletedAt: Date | null;
    }[]
  >`SELECT id, "maxUsers", activa, "authVersion", "deletedAt" FROM "Institution" WHERE id = ${institutionId} ${clause}`;
  if (!institution || institution.deletedAt)
    throw new NotFoundException('Institución no encontrada');
  return institution;
}
