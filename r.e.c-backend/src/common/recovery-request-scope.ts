import { Prisma } from '@prisma/client';
import { Actor } from './tenant';
import { UserRole } from '../users/dto/user-role.enum';

/** Historical records need a coherent tenant, not a current enrollment.
 * Archived same-school participants and subjects do not erase history. */
export function recoveryRequestTenantWhere(
  school: number,
): Prisma.RecoveryRequestWhereInput {
  return {
    deletedAt: null,
    group: { institutionId: school, grade: { institutionId: school } },
    student: { institutionId: school },
    teacher: { institutionId: school },
    subject: { institutionId: school },
  };
}

export const recoveryAccessSelect = {
  deletedAt: true,
  studentId: true,
  teacherId: true,
  group: {
    select: { institutionId: true, grade: { select: { institutionId: true } } },
  },
  student: { select: { institutionId: true } },
  teacher: { select: { institutionId: true } },
  subject: { select: { institutionId: true } },
} satisfies Prisma.RecoveryRequestSelect;

type RecoveryIdentity = Prisma.RecoveryRequestGetPayload<{
  select: typeof recoveryAccessSelect;
}>;

/** Shared by HTTP history, both socket namespaces and delivery to joined rooms. */
export function canReadRecoveryRequest(actor: Actor, row: RecoveryIdentity) {
  const school = actor.institutionId;
  if (
    !school ||
    row.deletedAt ||
    row.group.institutionId !== school ||
    row.group.grade.institutionId !== school ||
    row.student.institutionId !== school ||
    row.teacher.institutionId !== school ||
    row.subject.institutionId !== school
  )
    return false;
  return (
    actor.role === UserRole.SECRETARIA ||
    (actor.role === UserRole.PROFESOR && actor.userId === row.teacherId) ||
    (actor.role === UserRole.ESTUDIANTE && actor.userId === row.studentId)
  );
}

/** A bounded, set-based check for a request page, or a single write.
 * It does not infer the origin period of a legacy request; it tests only
 * current operational eligibility. Secretaría's historical intervention
 * remains separate. */
function currentRecoveryScope(school: number, periodId?: number) {
  return Prisma.sql`
    FROM "RecoveryRequest" r
    JOIN "Group" g ON g.id = r."groupId"
    JOIN "Grade" gr ON gr.id = g."gradeId"
    JOIN "Subject" s ON s.id = r."subjectId"
    JOIN "User" student ON student.id = r."studentId"
    JOIN "User" teacher ON teacher.id = r."teacherId"
    JOIN "StudentGroup" e ON e."studentId" = r."studentId" AND e."groupId" = r."groupId"
    JOIN "AcademicPeriod" p ON p.id = e."academicPeriodId"
    JOIN "GroupSubject" gs ON gs."groupId" = r."groupId" AND gs."subjectId" = r."subjectId"
    JOIN "TeacherAssignment" a ON a."teacherId" = r."teacherId"
      AND a."groupId" = r."groupId" AND a."subjectId" = r."subjectId"
      WHERE r."deletedAt" IS NULL
      AND g."institutionId" = ${school} AND gr."institutionId" = ${school}
      AND s."institutionId" = ${school} AND s."deletedAt" IS NULL
      AND student."institutionId" = ${school} AND student.role = 'ESTUDIANTE' AND student."deletedAt" IS NULL
      AND teacher."institutionId" = ${school} AND teacher.role = 'PROFESOR' AND teacher."deletedAt" IS NULL
      AND p."institutionId" = ${school} AND p.estado = 'ACTIVE'
      AND e.status = 'ACTIVE' AND e."endedAt" IS NULL AND e."deletedAt" IS NULL
      AND gs."isActive" AND (gs."academicPeriodId" IS NULL OR gs."academicPeriodId" = p.id)
      ${periodId === undefined ? Prisma.empty : Prisma.sql`AND p.id = ${periodId}`}
  `;
}

export async function currentRecoveryRequestIds(
  db: Pick<Prisma.TransactionClient, '$queryRaw'>,
  school: number,
  ids: number[],
  periodId?: number,
) {
  if (!ids.length) return new Set<number>();
  const rows = await db.$queryRaw<{ id: number }[]>`
    SELECT DISTINCT r.id
    ${currentRecoveryScope(school, periodId)}
    AND r.id IN (${Prisma.join(ids)})
  `;
  return new Set(rows.map((row) => row.id));
}

export type RecoveryPendingPreview = {
  id: number;
  groupName: string;
  subjectName: string;
  studentName: string | null;
  requestedAt: Date;
  dueDate: Date | null;
};

/** No history is downloaded: the DB counts eligible pending rows, then
 * returns at most four oldest waiting requests (stable ID tie-breaker). */
export async function currentRecoveryPendingPreview(
  db: Pick<Prisma.TransactionClient, '$queryRaw'>,
  school: number,
  actor: Actor,
  periodId: number,
) {
  if (actor.role !== UserRole.PROFESOR && actor.role !== UserRole.ESTUDIANTE)
    throw new Error('Unsupported recovery dashboard role');
  const actorCondition =
    actor.role === UserRole.PROFESOR
      ? Prisma.sql`r."teacherId"=${actor.userId}`
      : Prisma.sql`r."studentId"=${actor.userId}`;
  const rows = await db.$queryRaw<
    (RecoveryPendingPreview & { pending: number })[]
  >`
    WITH eligible AS (
      SELECT DISTINCT r.id,g.nombre AS "groupName",s.nombre AS "subjectName",
        CASE WHEN ${actor.role === UserRole.PROFESOR} THEN concat_ws(' ',student.nombres,student.apellidos) ELSE NULL END AS "studentName",
        r."requestedAt",r."dueDate"
      ${currentRecoveryScope(school, periodId)}
      AND ${actorCondition} AND r.status='PENDING'
    )
    SELECT *, COUNT(*) OVER()::int AS pending
    FROM eligible ORDER BY "requestedAt" ASC,id ASC LIMIT 4
  `;
  return {
    currentPending: rows[0]?.pending ?? 0,
    pendingPreview: rows.map((row) => ({
      id: row.id,
      groupName: row.groupName,
      subjectName: row.subjectName,
      studentName: row.studentName,
      requestedAt: row.requestedAt,
      dueDate: row.dueDate,
    })),
  };
}
