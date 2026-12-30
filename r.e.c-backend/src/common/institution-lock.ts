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
) {
  const [institution] = await tx.$queryRaw<
    { id: number; maxUsers: number }[]
  >`SELECT id, "maxUsers" FROM "Institution" WHERE id = ${institutionId} FOR NO KEY UPDATE`;
  if (!institution) throw new NotFoundException('Institución no encontrada');
  return institution;
}
