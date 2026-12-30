import { NotFoundException } from '@nestjs/common';
import { AcademicPeriodStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Serialize active-period transitions for one school across API instances.
 * Lock the institution, not the periods: even a school without an active
 * period must have a stable lock target. NO KEY UPDATE permits FK key-share
 * locks from ordinary inserts. The transaction uses fresh statement snapshots.
 */
export async function withInstitutionPeriodLock<T>(
  prisma: PrismaService,
  institutionId: number,
  operation: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      const institutions = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM "Institution" WHERE id = ${institutionId} FOR NO KEY UPDATE
      `;
      if (institutions.length === 0) {
        throw new NotFoundException('Institución no encontrada');
      }
      return operation(tx);
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
  );
}

export async function closeOtherActivePeriods(
  tx: Prisma.TransactionClient,
  institutionId: number,
  exceptPeriodId?: number,
) {
  return tx.academicPeriod.updateMany({
    where: {
      institutionId,
      estado: AcademicPeriodStatus.ACTIVE,
      ...(exceptPeriodId !== undefined ? { id: { not: exceptPeriodId } } : {}),
    },
    data: { estado: AcademicPeriodStatus.CLOSED },
  });
}

/** The caller must establish the authorized institution before calling. */
export async function activateInstitutionPeriod(
  prisma: PrismaService,
  institutionId: number,
  periodId: number,
) {
  return withInstitutionPeriodLock(prisma, institutionId, async (tx) => {
    const period = await tx.academicPeriod.findFirst({
      where: { id: periodId, institutionId },
      select: { id: true },
    });
    if (!period) throw new NotFoundException('Período académico no encontrado');

    await closeOtherActivePeriods(tx, institutionId, periodId);
    return tx.academicPeriod.update({
      where: { id: periodId, institutionId },
      data: { estado: AcademicPeriodStatus.ACTIVE },
    });
  });
}
