import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  AcademicPeriod,
  AcademicPeriodStatus,
  AcademicPeriodType,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { lockAcademicAssignmentManager } from './academic-offering-write';
import { provisionPeriodCurriculum } from './academic-period-curriculum';
import {
  captureClosedGradingPolicy,
  matchesClosedCalculationPolicy,
  parseClosedGradingPolicy,
  UNVERIFIED_CLOSED_GRADING_POLICY,
} from './closed-grading-policy';
import { Actor } from './tenant';
import { isISO8601 } from 'class-validator';
import {
  CreateAcademicPeriodDto,
  UpdateAcademicPeriodDto,
  periodDatePattern,
} from './dto/academic-period.dto';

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
  fechaInicio: period.fechaInicio?.toISOString() ?? null,
  fechaFin: period.fechaFin?.toISOString() ?? null,
  fechaCierre: period.fechaCierre?.toISOString() ?? null,
  closedGradingPolicy: period.closedGradingPolicy ?? null,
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
  if (!closed.length) return;
  // The transaction still holds the institution lock; capture only periods
  // which have never recorded a historical rule or reconciliation marker.
  const snapshot = closed.some((period) => period.closedGradingPolicy == null)
    ? await captureClosedGradingPolicy(tx, institutionId)
    : null;
  const captured = [];
  for (const period of closed) {
    const updated =
      period.closedGradingPolicy == null && snapshot
        ? await tx.academicPeriod.update({
            where: { id: period.id, institutionId },
            data: { closedGradingPolicy: snapshot },
          })
        : period;
    captured.push(
      periodAudit(actor, institutionId, updated, 'UPDATE', {
        estado: AcademicPeriodStatus.ACTIVE,
        closedGradingPolicy: period.closedGradingPolicy ?? null,
      }),
    );
  }
  await tx.auditLog.createMany({ data: captured });
}

function parsePeriodDate(value: string, label: string): Date {
  if (
    typeof value !== 'string' ||
    !periodDatePattern.test(value) ||
    !isISO8601(value, { strict: true, strictSeparator: true })
  ) {
    throw new BadRequestException(
      `${label}: usa una fecha válida (AAAA-MM-DD o ISO con zona horaria).`,
    );
  }
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()))
    throw new BadRequestException(`${label}: fecha inválida.`);
  return date;
}

export function assertPeriodRange(start: Date, end: Date) {
  if (
    !Number.isFinite(start?.getTime()) ||
    !Number.isFinite(end?.getTime()) ||
    start > end
  )
    throw new BadRequestException(
      'La fecha de fin no puede ser anterior a la fecha de inicio.',
    );
}

function validLabel(value: string, label: string, max: number) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    [...value.trim()].length > max
  )
    throw new BadRequestException(
      `${label}: debe tener entre 1 y ${max} caracteres.`,
    );
  return value.trim();
}

function validType(value: AcademicPeriodType) {
  if (!Object.values(AcademicPeriodType).includes(value))
    throw new BadRequestException('Tipo de período no válido.');
  return value;
}

async function assertUniqueCode(
  tx: Prisma.TransactionClient,
  school: number,
  codigo: string,
  except?: number,
) {
  const existing = await tx.academicPeriod.findUnique({
    where: { institutionId_codigo: { institutionId: school, codigo } },
    select: { id: true },
  });
  if (existing && existing.id !== except)
    throw new BadRequestException(
      `Ya existe un período con código "${codigo}" en esta institución.`,
    );
}

/** Both creation routes share validation, authorization, locks and audit.
 * The public platform action intentionally activates; school creation stays DRAFT. */
export async function createInstitutionPeriodRecord(
  prisma: PrismaService,
  actor: Actor,
  school: number,
  dto: CreateAcademicPeriodDto,
  active: boolean,
) {
  const nombre = validLabel(dto.nombre, 'Nombre del período', 120);
  const codigo = validLabel(dto.codigo, 'Código del período', 60);
  const tipo = validType(
    dto.tipo === undefined ? AcademicPeriodType.TERM : dto.tipo,
  );
  const fechaInicio = parsePeriodDate(dto.fechaInicio, 'Fecha de inicio');
  const fechaFin = parsePeriodDate(dto.fechaFin, 'Fecha de fin');
  assertPeriodRange(fechaInicio, fechaFin);
  const fechaCierre =
    dto.fechaCierre == null
      ? null
      : parsePeriodDate(dto.fechaCierre, 'Fecha de cierre');
  return withInstitutionPeriodLock(prisma, actor, school, async (tx) => {
    await assertUniqueCode(tx, school, codigo);
    if (active) await closeOtherActivePeriods(tx, actor, school);
    const period = await tx.academicPeriod.create({
      data: {
        institutionId: school,
        nombre,
        codigo,
        tipo,
        fechaInicio,
        fechaFin,
        fechaCierre: active ? null : fechaCierre,
        estado: active
          ? AcademicPeriodStatus.ACTIVE
          : AcademicPeriodStatus.DRAFT,
      },
    });
    if (active) await provisionPeriodCurriculum(tx, actor, school, period.id);
    await tx.auditLog.create({
      data: periodAudit(actor, school, period, 'CREATE', null),
    });
    return period;
  });
}

export async function updateInstitutionPeriodRecord(
  prisma: PrismaService,
  actor: Actor,
  school: number,
  periodId: number,
  dto: UpdateAcademicPeriodDto,
) {
  return withInstitutionPeriodLock(prisma, actor, school, async (tx) => {
    const period = await tx.academicPeriod.findFirst({
      where: { id: periodId, institutionId: school },
    });
    if (!period) throw new NotFoundException('Período académico no encontrado');
    const data: Prisma.AcademicPeriodUpdateInput = {};
    if (dto.nombre !== undefined)
      data.nombre = validLabel(dto.nombre, 'Nombre del período', 120);
    if (dto.codigo !== undefined) {
      const codigo = validLabel(dto.codigo, 'Código del período', 60);
      await assertUniqueCode(tx, school, codigo, period.id);
      data.codigo = codigo;
    }
    if (dto.tipo !== undefined) data.tipo = validType(dto.tipo);
    const start =
      dto.fechaInicio === undefined
        ? period.fechaInicio
        : parsePeriodDate(dto.fechaInicio, 'Fecha de inicio');
    const end =
      dto.fechaFin === undefined
        ? period.fechaFin
        : parsePeriodDate(dto.fechaFin, 'Fecha de fin');
    assertPeriodRange(start, end);
    if (dto.fechaInicio !== undefined) data.fechaInicio = start;
    if (dto.fechaFin !== undefined) data.fechaFin = end;
    if (dto.fechaCierre !== undefined)
      data.fechaCierre =
        dto.fechaCierre === null
          ? null
          : parsePeriodDate(dto.fechaCierre, 'Fecha de cierre');
    if (Object.keys(data).length === 0)
      throw new BadRequestException(
        'Indica al menos un campo para actualizar el período.',
      );
    const updated = await tx.academicPeriod.update({
      where: { id: periodId, institutionId: school },
      data,
    });
    await tx.auditLog.create({
      data: periodAudit(
        actor,
        school,
        updated,
        'UPDATE',
        periodSnapshot(period),
      ),
    });
    return updated;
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

    assertPeriodRange(period.fechaInicio, period.fechaFin);
    const frozen = parseClosedGradingPolicy(period.closedGradingPolicy);
    if (
      period.estado === AcademicPeriodStatus.CLOSED &&
      frozen &&
      !matchesClosedCalculationPolicy(
        frozen,
        await captureClosedGradingPolicy(tx, institutionId),
      )
    ) {
      throw new ConflictException(
        'El período tiene una regla de calificación de cierre distinta. Secretaría debe conciliarla antes de reabrirlo.',
      );
    }
    await closeOtherActivePeriods(tx, actor, institutionId, periodId);
    const active =
      period.estado === AcademicPeriodStatus.ACTIVE &&
      period.fechaCierre === null
        ? period
        : await tx.academicPeriod.update({
            where: { id: periodId, institutionId },
            data: {
              estado: AcademicPeriodStatus.ACTIVE,
              fechaCierre: null,
              // Reopening an old unverified closure must not manufacture
              // historical evidence at the next closure.
              ...(period.estado === AcademicPeriodStatus.CLOSED &&
              period.closedGradingPolicy == null
                ? { closedGradingPolicy: UNVERIFIED_CLOSED_GRADING_POLICY }
                : {}),
            },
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
      data: {
        estado: AcademicPeriodStatus.CLOSED,
        fechaCierre: new Date(),
        ...(period.closedGradingPolicy == null
          ? {
              closedGradingPolicy: await captureClosedGradingPolicy(
                tx,
                institutionId,
              ),
            }
          : {}),
      },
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
