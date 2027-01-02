import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { UserRole } from '../users/dto/user-role.enum';
import {
  lockAcademicGroupAccess,
  lockAcademicStaff,
} from './academic-offering-write';
import { parseClosedGradingPolicy } from './closed-grading-policy';
import { Actor, resolveInstitutionId } from './tenant';
import { ClosedFinalRectificationDto } from '../performance/dto/closed-final-rectification.dto';
import { MAX_ACADEMIC_INPUT_GRADE } from '../performance/dto/student-academic.dto';

const unavailable = 'Registro histórico no disponible';

/**
 * A closed-period final-grade rectification is intentionally separate from
 * activation and from the operational editor. Identity/security locks first,
 * then shared school lock, exact context and row. No historical backfill.
 */
export async function rectifyClosedAcademicFinal(
  tx: Prisma.TransactionClient,
  actor: Actor,
  groupId: number,
  periodId: number,
  studentId: number,
  subjectId: number,
  dto: ClosedFinalRectificationDto,
) {
  if (actor.role !== UserRole.SECRETARIA)
    throw new ForbiddenException(
      'Sólo Secretaría puede rectificar una definitiva histórica',
    );
  const school = resolveInstitutionId(actor);
  // Avoid locking an unrelated tenant's user row even for a guessed ID.
  const target = await tx.user.findFirst({
    where: {
      id: studentId,
      institutionId: school,
      role: 'ESTUDIANTE',
      deletedAt: null,
    },
    select: { id: true },
  });
  if (!target) throw new NotFoundException(unavailable);
  const { users } = await lockAcademicStaff(tx, actor, [studentId]);
  const student = users.find((u) => u.id === studentId);
  if (
    !student ||
    student.deletedAt ||
    student.institutionId !== school ||
    student.role !== UserRole.ESTUDIANTE
  )
    throw new NotFoundException(unavailable);
  await lockAcademicGroupAccess(tx, actor, school, groupId, subjectId);

  const [period] = await tx.$queryRaw<
    {
      id: number;
      estado: string;
      fechaCierre: Date | null;
      closedGradingPolicy: unknown;
    }[]
  >`
    SELECT id, estado, "fechaCierre", "closedGradingPolicy" FROM "AcademicPeriod"
    WHERE id = ${periodId} AND "institutionId" = ${school} FOR SHARE
  `;
  if (!period) throw new NotFoundException(unavailable);
  if (period.estado !== 'CLOSED')
    throw new ConflictException('La rectificación requiere un período cerrado');
  const frozen = parseClosedGradingPolicy(period.closedGradingPolicy);
  if (!frozen || !period.fechaCierre)
    throw new ConflictException(
      'La regla histórica requiere conciliación antes de rectificar',
    );

  // Current authorization is separate from the frozen calculation rule.
  // The existing school flag defaults to false; absence is not authorization.
  // Only a documented institutional decision may enable these permissions.
  const [authorization] = await tx.$queryRaw<
    {
      allowClosedPeriodEdits: boolean;
      allowFinalOverride: boolean;
    }[]
  >`
    SELECT "allowClosedPeriodEdits", "allowFinalOverride" FROM "InstitutionGradingPolicy"
    WHERE "institutionId" = ${school} FOR SHARE
  `;
  if (
    !authorization?.allowClosedPeriodEdits ||
    !authorization.allowFinalOverride
  )
    throw new ForbiddenException(
      'La institución no ha autorizado rectificaciones de definitivas cerradas',
    );
  if (
    !Number.isFinite(dto.nuevaDefinitiva) ||
    dto.nuevaDefinitiva < 0 ||
    dto.nuevaDefinitiva >
      Math.min(frozen.gradeScaleMax, MAX_ACADEMIC_INPUT_GRADE)
  )
    throw new ConflictException(
      'La definitiva está fuera de la escala aplicable al cierre',
    );

  const [offering] = await tx.$queryRaw<{ id: number }[]>`
    SELECT o.id FROM "AcademicOffering" o
    JOIN "Subject" s ON s.id = o."subjectId"
    WHERE o."groupId" = ${groupId} AND o."subjectId" = ${subjectId}
      AND o."academicPeriodId" = ${periodId} AND o."deletedAt" IS NULL
      AND o."createdAt" <= ${period.fechaCierre}
      AND s."institutionId" = ${school} AND s."deletedAt" IS NULL
    FOR SHARE OF o, s
  `;
  if (!offering) throw new NotFoundException(unavailable);
  const [enrollment] = await tx.$queryRaw<{ id: number }[]>`
    SELECT id FROM "StudentGroup"
    WHERE "studentId" = ${studentId} AND "groupId" = ${groupId}
      AND "academicPeriodId" = ${periodId} AND "deletedAt" IS NULL
      AND status IN ('ACTIVE', 'CLOSED', 'PROMOTED', 'REPEATING')
      AND "createdAt" <= ${period.fechaCierre}
    FOR SHARE
  `;
  if (!enrollment) throw new NotFoundException(unavailable);

  const [lockedRecord] = await tx.$queryRaw<{ id: number }[]>`
    SELECT id FROM "StudentAcademicRecord"
      WHERE "studentId" = ${studentId} AND "groupId" = ${groupId}
        AND "subjectId" = ${subjectId} AND "academicOfferingId" = ${offering.id}
        AND "publicId" = ${dto.expectedRecordId}
        AND "createdAt" <= ${period.fechaCierre}
      FOR NO KEY UPDATE
  `;
  if (!lockedRecord) throw new NotFoundException(unavailable);
  const select = {
    id: true,
    publicId: true,
    notaFinal: true,
    finalOverride: true,
    finalSource: true,
    finalUpdatedAt: true,
    updatedByTeacherId: true,
    updatedAt: true,
  } satisfies Prisma.StudentAcademicRecordSelect;
  const previous = await tx.studentAcademicRecord.findUniqueOrThrow({
    where: { id: lockedRecord.id },
    select,
  });
  if (previous.notaFinal === null)
    throw new ConflictException(
      'No hay una definitiva existente para rectificar',
    );
  if (
    previous.updatedAt.toISOString() !== dto.expectedUpdatedAt ||
    previous.notaFinal !== dto.expectedNotaFinal
  )
    throw new ConflictException(
      'La definitiva cambió. Consulta de nuevo antes de rectificar',
    );
  if (previous.notaFinal === dto.nuevaDefinitiva)
    throw new ConflictException('La nueva definitiva debe ser distinta');

  // Validate service-boundary inputs as well as the controller DTO.
  const motivo = dto.motivo?.trim();
  const referencia = dto.referenciaAutorizacion?.trim();
  if (
    !motivo ||
    motivo.length < 8 ||
    motivo.length > 500 ||
    /\p{C}/u.test(motivo) ||
    !/[\p{L}\p{N}]/u.test(motivo) ||
    !referencia ||
    referencia.length < 3 ||
    referencia.length > 120 ||
    /\p{C}/u.test(referencia) ||
    !/[\p{L}\p{N}]/u.test(referencia)
  )
    throw new ConflictException(
      'Se requiere un motivo y una referencia de autorización válidos',
    );
  const now = new Date();
  // Optimistic version must advance even in an unusually fast write or
  // under clock skew. Do not manufacture a future historical timestamp.
  if (now <= previous.updatedAt)
    throw new ConflictException(
      'No se pudo avanzar la versión de la nota. Consulta de nuevo antes de rectificar',
    );
  const next = await tx.studentAcademicRecord.update({
    where: { id: previous.id },
    data: {
      notaFinal: dto.nuevaDefinitiva,
      finalOverride: dto.nuevaDefinitiva,
      finalSource: 'OVERRIDE',
      finalUpdatedAt: now,
      updatedAt: now,
      updatedByTeacherId: actor.userId,
    },
    select,
  });
  const snapshot = (row: typeof previous): Prisma.InputJsonObject => ({
    academicPeriodId: periodId,
    academicOfferingId: offering.id,
    enrollmentId: enrollment.id,
    groupId,
    subjectId,
    studentId,
    notaFinal: row.notaFinal,
    finalOverride: row.finalOverride,
    finalSource: row.finalSource,
    finalUpdatedAt: row.finalUpdatedAt?.toISOString() ?? null,
    updatedByTeacherId: row.updatedByTeacherId,
    updatedAt: row.updatedAt.toISOString(),
  });
  const audit = await tx.auditLog.create({
    data: {
      userId: actor.userId,
      institutionId: school,
      tableName: 'StudentAcademicRecord',
      recordId: String(previous.id),
      action: 'UPDATE',
      createdAt: now,
      oldValues: snapshot(previous),
      newValues: {
        ...snapshot(next),
        rectificacion: {
          tipo: 'DEFINITIVA_PERIODO_CERRADO',
          motivo,
          referenciaAutorizacion: referencia,
          permisosInstitucionales: {
            allowClosedPeriodEdits: authorization.allowClosedPeriodEdits,
            allowFinalOverride: authorization.allowFinalOverride,
          },
          fecha: now.toISOString(),
          reglaVersion: frozen.version,
          fechaCierre: period.fechaCierre.toISOString(),
          escala: frozen.gradeScaleMax,
        },
      },
    },
    select: { id: true, createdAt: true },
  });
  return {
    recordId: next.publicId,
    periodId,
    notaFinal: next.notaFinal,
    finalOverride: next.finalOverride,
    finalSource: next.finalSource,
    updatedAt: next.updatedAt,
    auditId: audit.id,
    fecha: audit.createdAt,
  };
}
