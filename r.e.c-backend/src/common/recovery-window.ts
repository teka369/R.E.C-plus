import { Prisma } from '@prisma/client';

/** Read the active academic period and its formal recovery window in one
 * statement/snapshot. A missing window is intentionally not an open period. */
export async function activeRecoveryWindow(
  db: Pick<Prisma.TransactionClient, '$queryRaw'>,
  school: number,
) {
  const [row] = await db.$queryRaw<
    {
      id: number;
      startAt: Date | null;
      endAt: Date | null;
    }[]
  >`
    SELECT p.id, c."startAt", c."endAt"
    FROM "AcademicPeriod" p LEFT JOIN "RecoveryConfig" c
      ON c."academicPeriodId" = p.id
    WHERE p."institutionId" = ${school} AND p.estado = 'ACTIVE'
    ORDER BY p."createdAt" DESC, p.id DESC LIMIT 1
  `;
  return row ?? null;
}
