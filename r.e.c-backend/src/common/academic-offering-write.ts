import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { assertGlobalPlatformIdentity } from '../auth/platform-admin-lock';
import { lockUserSecurity } from '../auth/user-security-lock';
import { matchesAuthVersion } from '../auth/institution-auth-version';
import { UserRole } from '../users/dto/user-role.enum';
import { lockInstitution } from './institution-lock';
import { Actor, resolveInstitutionId } from './tenant';

/** Both template and student grade writes use the same order of locks.
 * Never authorize an academic write solely by membership of an institution.
 */
export async function lockAcademicStaff(
  tx: Prisma.TransactionClient,
  actor: Actor,
  relatedUsers: number[] = [],
) {
  if (actor.role !== UserRole.SECRETARIA && actor.role !== UserRole.PROFESOR)
    throw new ForbiddenException(
      'No autorizado para editar evaluaciones o notas',
    );
  return lockAcademicActor(
    tx,
    actor,
    resolveInstitutionId(actor),
    relatedUsers,
    'shared',
  );
}

/** Recovery participants share the same identity and institution locks as
 * enrollment, academic-period and curriculum writers. */
export async function lockAcademicRecoveryActor(
  tx: Prisma.TransactionClient,
  actor: Actor,
  relatedUsers: number[] = [],
) {
  if (
    actor.role !== UserRole.ESTUDIANTE &&
    actor.role !== UserRole.PROFESOR &&
    actor.role !== UserRole.SECRETARIA
  )
    throw new ForbiddenException('No autorizado para gestionar recuperaciones');
  return lockAcademicActor(
    tx,
    actor,
    resolveInstitutionId(actor),
    relatedUsers,
    'shared',
  );
}

/** Existing Secretaría/Super Admin configuration permissions, scoped to a
 * real school's group. Exclusive school lock serializes setup/removal with
 * grade writes and period transitions. Platform actor does not gain grade rights.
 */
export async function lockAcademicAssignmentManager(
  tx: Prisma.TransactionClient,
  actor: Actor,
  school: number,
  relatedUsers: number[] = [],
) {
  if (actor.role !== UserRole.SECRETARIA && actor.role !== UserRole.SUPER_ADMIN)
    throw new ForbiddenException('No autorizado para gestionar asignaciones');
  if (actor.role === UserRole.SUPER_ADMIN) assertGlobalPlatformIdentity(actor);
  if (
    actor.role !== UserRole.SUPER_ADMIN &&
    resolveInstitutionId(actor) !== school
  )
    throw new ForbiddenException('Asignación fuera de su institución');
  return lockAcademicActor(tx, actor, school, relatedUsers, 'exclusive');
}

async function lockAcademicActor(
  tx: Prisma.TransactionClient,
  actor: Actor,
  school: number,
  relatedUsers: number[],
  mode: 'shared' | 'exclusive',
) {
  const users = await lockUserSecurity(tx, [actor.userId, ...relatedUsers]);
  const staff = users.find((u) => u.id === actor.userId);
  if (
    !staff ||
    staff.deletedAt ||
    staff.mustChangePassword ||
    staff.role !== actor.role ||
    staff.institutionId !==
      (actor.role === UserRole.SUPER_ADMIN
        ? (actor.institutionId ?? null)
        : school) ||
    !matchesAuthVersion(staff.authVersion, actor.userAuthVersion)
  )
    throw new UnauthorizedException(
      'La cuenta cambió; vuelve a iniciar sesión',
    );
  const inst = await lockInstitution(tx, school, mode);
  if (
    !inst.activa ||
    (actor.role !== UserRole.SUPER_ADMIN &&
      !matchesAuthVersion(inst.authVersion, actor.institutionAuthVersion))
  )
    throw new UnauthorizedException(
      'La institución cambió; vuelve a iniciar sesión',
    );
  if (
    actor.sessionFamilyId &&
    !(await tx.authSession.findFirst({
      where: {
        userId: actor.userId,
        familyId: actor.sessionFamilyId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    }))
  )
    throw new UnauthorizedException('Sesión revocada');
  return { school, users };
}

export async function lockAcademicGroupAccess(
  tx: Prisma.TransactionClient,
  actor: Actor,
  school: number,
  groupId: number,
  subjectId: number,
) {
  const [group] = await tx.$queryRaw<
    { id: number; directorId: number | null }[]
  >`
    SELECT g.id, g."directorId" FROM "Group" g
    WHERE g.id = ${groupId} AND g."institutionId" = ${school}
      AND EXISTS (SELECT 1 FROM "Grade" gr WHERE gr.id = g."gradeId"
        AND gr."institutionId" = ${school}) FOR SHARE OF g`;
  if (!group) throw new ForbiddenException('No autorizado para este grupo');
  if (actor.role === UserRole.PROFESOR && group.directorId !== actor.userId) {
    // TeacherAssignment is the current group/subject authorization source.
    // Its offering mirror is synchronized on configuration writes, not a second role grant.
    const assignments = await tx.$queryRaw<{ id: number }[]>`
      SELECT id FROM "TeacherAssignment" WHERE "teacherId" = ${actor.userId}
        AND "groupId" = ${groupId} AND "subjectId" = ${subjectId} FOR SHARE`;
    if (!assignments.length)
      throw new ForbiddenException(
        'No autorizado para editar esta materia en el grupo',
      );
  }
}

/** A tenant must not have two live periods: never use a first-row fallback
 * for either a read snapshot or a write with a school lock. */
export function uniqueActivePeriod<T>(periods: T[]): T | undefined {
  if (periods.length > 1)
    throw new ConflictException(
      'Hay más de un período académico activo. Contacta a Secretaría.',
    );
  return periods[0];
}

const lockedActivePeriod = Symbol('lockedActivePeriod');
type LockedActivePeriod = {
  id: number;
  school: number;
  [lockedActivePeriod]: true;
};

/** Called after the existing shared school lock and group authorization.
 * Activation/closure uses the exclusive school lock. Lock the unique active
 * period before selecting enrollment, and reject inconsistent imported state
 * even if a client explicitly names one of several active periods. */
export async function lockUniqueActiveAcademicPeriod(
  tx: Prisma.TransactionClient,
  school: number,
  expectedPeriodId?: number | null,
): Promise<LockedActivePeriod> {
  const periods = await tx.$queryRaw<
    { id: number; previouslyClosed: boolean }[]
  >`
    SELECT id, ("closedGradingPolicy" IS NOT NULL) AS "previouslyClosed"
    FROM "AcademicPeriod" WHERE "institutionId" = ${school}
      AND estado = 'ACTIVE' ORDER BY id LIMIT 2 FOR SHARE`;
  const period = uniqueActivePeriod(periods);
  if (!period)
    throw new ConflictException(
      'El período no está activo. Actualiza la gestión académica.',
    );
  if (expectedPeriodId != null && expectedPeriodId !== period.id)
    throw new ConflictException(
      'El período cambió. Actualiza la gestión académica antes de guardar.',
    );
  // Reactivation can restore other operational context, but never turns
  // a previously closed gradebook into an ordinary editable one. The only
  // historical definitive write is the explicit audited rectification.
  if (period.previouslyClosed)
    throw new ConflictException(
      'El período ya tuvo un cierre. Secretaría debe cerrarlo y usar la rectificación histórica autorizada.',
    );
  return { id: period.id, school, [lockedActivePeriod]: true };
}

export async function lockActiveAcademicOffering(
  tx: Prisma.TransactionClient,
  period: LockedActivePeriod,
  groupId: number,
  subjectId: number,
) {
  const { school, id: periodId } = period;
  const groupSubject = await tx.$queryRaw<{ id: number }[]>`
    SELECT gs.id FROM "GroupSubject" gs JOIN "Subject" s ON s.id = gs."subjectId"
      WHERE gs."groupId" = ${groupId} AND gs."subjectId" = ${subjectId}
      AND s."institutionId" = ${school} AND s."deletedAt" IS NULL AND gs."isActive" = true
      FOR SHARE OF gs, s`;
  if (!groupSubject.length)
    throw new NotFoundException('La materia no está asignada a ese grupo');
  const [offering] = await tx.$queryRaw<{ id: number }[]>`
    SELECT id FROM "AcademicOffering"
      WHERE "groupId" = ${groupId} AND "subjectId" = ${subjectId}
        AND "academicPeriodId" = ${periodId}
        AND "isActive" = true AND "deletedAt" IS NULL
      FOR NO KEY UPDATE`;
  if (!offering)
    throw new BadRequestException('No hay oferta activa para esta materia');
  return offering;
}
