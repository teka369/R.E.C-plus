import { ConflictException, NotFoundException } from '@nestjs/common';
import { AcademicPeriod, AcademicPeriodStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { lockAcademicAssignmentManager } from './academic-offering-write';
import { provisionPeriodCurriculum } from './academic-period-curriculum';
import { Actor } from './tenant';

/**
 * Serialize active-period transitions for one school across API instances.
 * Lock the institution, not the periods: even a school without an active
 * period must have a stable lock target. NO KEY UPDATE permits FK key-share
 * locks from ordinary inserts. The transaction uses fresh statement snapshots.
 */
export async function withInstitutionPeriodLock<T>(
  prisma: PrismaService,
  actor: Actor,
  institutionId: number,
  operation: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await lockAcademicAssignmentManager(tx, actor, institutionId);
      return operation(tx);
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
  );
}

const periodSnapshot = (period: AcademicPeriod): Prisma.InputJsonObject => ({
  codigo: period.codigo,
  nombre: period.nombre,
  tipo: period.tipo,
  estado: period.estado,
  fechaCierre: period.fechaCierre?.toISOString() ?? null,
});

export function periodAudit(
  actor: Actor,
  school: number,
  period: AcademicPeriod,
  action: 'CREATE' | 'UPDATE' | 'DELETE',
  before: Prisma.InputJsonObject | null,
): Prisma.AuditLogCreateManyInput {
  return {
    institutionId: school,
    userId: actor.userId,
    tableName: 'AcademicPeriod',
    recordId: String(period.id),
    action,
    oldValues: before ?? Prisma.DbNull,
    newValues: action === 'DELETE' ? Prisma.DbNull : periodSnapshot(period),
  };
}

export async function closeOtherActivePeriods(
  tx: Prisma.TransactionClient,
  actor: Actor,
  institutionId: number,
  exceptPeriodId?: number,
) {
  const closed = await tx.academicPeriod.updateManyAndReturn({
    where: {
      institutionId,
      estado: AcademicPeriodStatus.ACTIVE,
      ...(exceptPeriodId !== undefined ? { id: { not: exceptPeriodId } } : {}),
    },
    data: { estado: AcademicPeriodStatus.CLOSED, fechaCierre: new Date() },
  });
  if (closed.length)
    await tx.auditLog.createMany({
      data: closed.map((period) =>
        periodAudit(actor, institutionId, period, 'UPDATE', {
          estado: AcademicPeriodStatus.ACTIVE,
        }),
      ),
    });
}

/** The caller must establish the authorized institution before calling. */
export async function activateInstitutionPeriod(
  prisma: PrismaService,
  actor: Actor,
  institutionId: number,
  periodId: number,
) {
  return withInstitutionPeriodLock(prisma, actor, institutionId, async (tx) => {
    const period = await tx.academicPeriod.findFirst({
      where: { id: periodId, institutionId },
    });
    if (!period) throw new NotFoundException('Período académico no encontrado');

    await closeOtherActivePeriods(tx, actor, institutionId, periodId);
    const active =
      period.estado === AcademicPeriodStatus.ACTIVE &&
      period.fechaCierre === null
        ? period
        : await tx.academicPeriod.update({
            where: { id: periodId, institutionId },
            data: { estado: AcademicPeriodStatus.ACTIVE, fechaCierre: null },
          });
    await provisionPeriodCurriculum(tx, actor, institutionId, active.id);
    if (active !== period)
      await tx.auditLog.create({
        data: periodAudit(
          actor,
          institutionId,
          active,
          'UPDATE',
          periodSnapshot(period),
        ),
      });
    return active;
  });
}

/** Closing and activation serialize with the same school lock and authorization. */
export async function closeInstitutionPeriod(
  prisma: PrismaService,
  actor: Actor,
  institutionId: number,
  periodId: number,
) {
  return withInstitutionPeriodLock(prisma, actor, institutionId, async (tx) => {
    const period = await tx.academicPeriod.findFirst({
      where: { id: periodId, institutionId },
    });
    if (!period) throw new NotFoundException('Período académico no encontrado');
    if (period.estado === AcademicPeriodStatus.CLOSED) return period;
    const closed = await tx.academicPeriod.update({
      where: { id: periodId, institutionId },
      data: { estado: AcademicPeriodStatus.CLOSED, fechaCierre: new Date() },
    });
    await tx.auditLog.create({
      data: periodAudit(
        actor,
        institutionId,
        closed,
        'UPDATE',
        periodSnapshot(period),
      ),
    });
    return closed;
  });
}

/** A platform delete must not cascade away grades, enrollment or recovery
 * history. A completely unused draft is the only disposable lifecycle state.
 * Lock the period FOR UPDATE before verifying references, excluding new FKs.
 */
export async function deleteUnusedInstitutionPeriod(
  prisma: PrismaService,
  actor: Actor,
  institutionId: number,
  periodId: number,
) {
  return withInstitutionPeriodLock(prisma, actor, institutionId, async (tx) => {
    const [period] = await tx.$queryRaw<{ estado: AcademicPeriodStatus }[]>`
      SELECT estado FROM "AcademicPeriod" WHERE id = ${periodId}
        AND "institutionId" = ${institutionId} FOR UPDATE`;
    if (!period) throw new NotFoundException('Período académico no encontrado');
    if (period.estado !== AcademicPeriodStatus.DRAFT)
      throw new ConflictException(
        'Solo se pueden eliminar períodos en borrador. Conserva o cierra los períodos que ya se activaron.',
      );
    const linked = await tx.academicPeriod.findFirst({
      where: {
        id: periodId,
        institutionId,
        OR: [
          { studentGroups: { some: {} } },
          { groupSubjects: { some: {} } },
          { academicOfferings: { some: {} } },
          { gradePerformances: { some: {} } },
          { recoveryConfigs: { some: {} } },
          { recoverySchedules: { some: {} } },
          { syllabi: { some: {} } },
        ],
      },
      select: { id: true },
    });
    if (linked)
      throw new ConflictException(
        'El período tiene datos académicos asociados y no se puede eliminar.',
      );
    const deleted = await tx.academicPeriod.delete({
      where: { id: periodId, institutionId },
    });
    await tx.auditLog.create({
      data: periodAudit(
        actor,
        institutionId,
        deleted,
        'DELETE',
        periodSnapshot(deleted),
      ),
    });
    return deleted;
  });
}
