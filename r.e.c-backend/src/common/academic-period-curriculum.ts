import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Actor } from './tenant';

// Keep rollover set-based: statement count does not grow with the number of
// groups, subjects or teachers. Every change and its audit share one transaction.
const curriculum = (school: number) => Prisma.sql`
  SELECT gs.id, gs."groupId", gs."subjectId", gs."academicPeriodId",
         gs."weeklyHours", gs."isActive"
    FROM "GroupSubject" gs
    JOIN "Group" g ON g.id = gs."groupId"
    JOIN "Grade" gr ON gr.id = g."gradeId"
    JOIN "Subject" s ON s.id = gs."subjectId"
   WHERE g."institutionId" = ${school} AND gr."institutionId" = ${school}
     AND s."institutionId" = ${school} AND s."deletedAt" IS NULL
     AND gs."isActive" = true
`;

const audit = (
  actor: Actor,
  school: number,
  table: string,
  action: 'CREATE' | 'UPDATE' | 'DELETE',
) => Prisma.sql`
  INSERT INTO "AuditLog" ("userId", "institutionId", "tableName", action,
                          "recordId", "oldValues", "newValues")
  SELECT ${actor.userId}, ${school}, ${table}, ${action}, id::text, before, after
    FROM changes
`;

/**
 * Materialize only the current curriculum of this school. Existing global
 * GroupSubject and TeacherAssignment are configuration, not enrollments.
 * Do not copy student groups, grade records, evaluations or prior offers.
 * Caller holds the same exclusive school lock as assignment management.
 */
export async function provisionPeriodCurriculum(
  tx: Prisma.TransactionClient,
  actor: Actor,
  school: number,
  periodId: number,
) {
  // Detect inconsistent ownership instead of turning legacy corruption into
  // another period's curriculum. Do not expose unrelated-school identifiers.
  const [check] = await tx.$queryRaw<{ invalid: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM "GroupSubject" gs
        JOIN "Group" g ON g.id = gs."groupId"
        JOIN "Grade" gr ON gr.id = g."gradeId"
        JOIN "Subject" s ON s.id = gs."subjectId"
       WHERE gs."isActive" AND (g."institutionId" = ${school} OR s."institutionId" = ${school})
         AND (g."institutionId" <> s."institutionId" OR gr."institutionId" <> g."institutionId")
      UNION ALL
      SELECT 1 FROM "AcademicOffering" o
        JOIN "Group" g ON g.id = o."groupId"
        JOIN "Grade" gr ON gr.id = g."gradeId"
        JOIN "Subject" s ON s.id = o."subjectId"
        LEFT JOIN "GroupSubject" gs ON gs.id = o."groupSubjectId"
       WHERE o."academicPeriodId" = ${periodId}
         AND (g."institutionId" <> ${school} OR gr."institutionId" <> ${school}
              OR s."institutionId" <> ${school}
              OR (gs.id IS NOT NULL AND (gs."groupId" <> o."groupId" OR gs."subjectId" <> o."subjectId")))
    ) AS invalid`;
  if (check.invalid)
    throw new ConflictException(
      'El currículo tiene relaciones incompatibles entre colegios. Corrige las asignaciones antes de activar el período.',
    );

  // Lock eligible catalog rows against concurrent deletion/archive. The
  // user-security lock must never be acquired after the school lock; role/
  // school changes or archival of assigned teachers are already prevented by
  // the user service. Every mirror still checks current user membership.
  await tx.$queryRaw`
    SELECT count(*) FROM (
      SELECT gs.id FROM "GroupSubject" gs
        JOIN "Group" g ON g.id = gs."groupId"
        JOIN "Grade" gr ON gr.id = g."gradeId"
        JOIN "Subject" s ON s.id = gs."subjectId"
       WHERE g."institutionId" = ${school} AND gr."institutionId" = ${school}
         AND s."institutionId" = ${school} AND s."deletedAt" IS NULL AND gs."isActive"
       ORDER BY gs.id FOR SHARE OF g, gr, s
    ) locked`;

  await tx.$executeRaw`
    WITH changes AS (
      UPDATE "GroupSubject" gs SET "academicPeriodId" = ${periodId}
        FROM (${curriculum(school)}) previous
       WHERE gs.id = previous.id AND gs."academicPeriodId" IS DISTINCT FROM ${periodId}
       RETURNING gs.id, to_jsonb(previous) - 'id' AS before,
         jsonb_build_object('groupId', gs."groupId", 'subjectId', gs."subjectId",
           'academicPeriodId', gs."academicPeriodId", 'weeklyHours', gs."weeklyHours",
           'isActive', gs."isActive") AS after
    ) ${audit(actor, school, 'GroupSubject', 'UPDATE')}`;

  await tx.$executeRaw`
    WITH changes AS (
      INSERT INTO "AcademicOffering" ("groupId", "subjectId", "academicPeriodId",
        "groupSubjectId", "weeklyHours", "isActive", "updatedAt")
      SELECT "groupId", "subjectId", ${periodId}, id, "weeklyHours", true, CURRENT_TIMESTAMP
        FROM (${curriculum(school)}) valid
       WHERE NOT EXISTS (
         SELECT 1 FROM "AcademicOffering" existing
          WHERE existing."groupId" = valid."groupId" AND existing."subjectId" = valid."subjectId"
            AND existing."academicPeriodId" = ${periodId}
       )
      ON CONFLICT ("groupId", "subjectId", "academicPeriodId") DO NOTHING
      RETURNING id, NULL::jsonb AS before,
        jsonb_build_object('groupId', "groupId", 'subjectId', "subjectId",
          'academicPeriodId', "academicPeriodId", 'groupSubjectId', "groupSubjectId",
          'weeklyHours', "weeklyHours", 'isActive', "isActive", 'deletedAt', "deletedAt") AS after
    ) ${audit(actor, school, 'AcademicOffering', 'CREATE')}`;

  // A legacy active offer may have no GroupSubject pointer. Repair that
  // pointer; do not reactivate explicitly disabled/deleted offers. On reopening
  // a period, an offer whose curriculum was retired is no longer operational.
  // Notes/evaluations and the old periods remain untouched.
  // Use the unique group/subject key and already-joined tenant catalog.
  // Rejoining the whole curriculum per offer caused 1,000 full curriculum
  // scans when fresh cohorts had stale planner statistics.
  await tx.$executeRaw`
    WITH candidates AS (
      SELECT o.id, to_jsonb(o) - 'id' AS before, valid.id AS link,
             valid.id IS NOT NULL AS active
        FROM "AcademicOffering" o
        JOIN "Group" g ON g.id = o."groupId"
        JOIN "Grade" gr ON gr.id = g."gradeId"
        JOIN "Subject" s ON s.id = o."subjectId"
        LEFT JOIN "GroupSubject" valid
          ON valid."groupId" = o."groupId" AND valid."subjectId" = o."subjectId"
          AND valid."isActive" AND s."deletedAt" IS NULL
          AND gr."institutionId" = ${school}
       WHERE o."academicPeriodId" = ${periodId} AND g."institutionId" = ${school}
         AND s."institutionId" = ${school} AND o."isActive" AND o."deletedAt" IS NULL
         AND (valid.id IS NULL OR o."groupSubjectId" IS DISTINCT FROM valid.id)
    ), changes AS (
      UPDATE "AcademicOffering" o
         SET "groupSubjectId" = COALESCE(candidates.link, o."groupSubjectId"),
             "isActive" = candidates.active, "updatedAt" = CURRENT_TIMESTAMP
        FROM candidates WHERE o.id = candidates.id
       RETURNING o.id, candidates.before, to_jsonb(o) - 'id' AS after
    ) ${audit(actor, school, 'AcademicOffering', 'UPDATE')}`;

  // Retain old per-period mirrors. The legacy pointer is only the current
  // operational projection, so clear it when there is no valid active offer.
  // A foreign-school teacher assignment is never copied or rewritten.
  await tx.$executeRaw`
    WITH candidates AS (
      SELECT a.id, a."teacherId", a."groupId", a."subjectId",
             a."academicOfferingId" AS old_offer, o.id AS new_offer
        FROM "TeacherAssignment" a
        JOIN "Group" g ON g.id = a."groupId"
        JOIN "Grade" gr ON gr.id = g."gradeId"
        JOIN "Subject" s ON s.id = a."subjectId"
        JOIN "User" u ON u.id = a."teacherId"
        LEFT JOIN "GroupSubject" valid
          ON valid."groupId" = a."groupId" AND valid."subjectId" = a."subjectId"
          AND valid."isActive" AND s."deletedAt" IS NULL
        LEFT JOIN "AcademicOffering" o ON o."groupId" = valid."groupId"
          AND o."subjectId" = valid."subjectId" AND o."academicPeriodId" = ${periodId}
          AND o."isActive" AND o."deletedAt" IS NULL
          AND u.role = 'PROFESOR' AND u."deletedAt" IS NULL
       WHERE g."institutionId" = ${school} AND gr."institutionId" = ${school}
         AND s."institutionId" = ${school} AND u."institutionId" = ${school}
         AND a."academicOfferingId" IS DISTINCT FROM o.id
    ), changes AS (
      UPDATE "TeacherAssignment" a SET "academicOfferingId" = candidates.new_offer
        FROM candidates WHERE a.id = candidates.id
       RETURNING a.id,
         jsonb_build_object('teacherId', a."teacherId", 'groupId', a."groupId",
           'subjectId', a."subjectId", 'academicOfferingId', candidates.old_offer) AS before,
         jsonb_build_object('teacherId', a."teacherId", 'groupId', a."groupId",
           'subjectId', a."subjectId", 'academicOfferingId', a."academicOfferingId") AS after
    ) ${audit(actor, school, 'TeacherAssignment', 'UPDATE')}`;

  // Reconcile mirrors only in the period becoming active. A closed period
  // retains its other mirrors as historical evidence; a reopened period must
  // not grant permissions to a teacher removed in the meantime.
  const currentTeachers = Prisma.sql`
    SELECT a."teacherId", o.id AS "academicOfferingId"
      FROM (${curriculum(school)}) valid
      JOIN "AcademicOffering" o ON o."groupId" = valid."groupId"
        AND o."subjectId" = valid."subjectId" AND o."academicPeriodId" = ${periodId}
      JOIN "TeacherAssignment" a ON a."groupId" = valid."groupId"
        AND a."subjectId" = valid."subjectId"
      JOIN "User" u ON u.id = a."teacherId"
     WHERE o."isActive" AND o."deletedAt" IS NULL AND u."institutionId" = ${school}
       AND u.role = 'PROFESOR' AND u."deletedAt" IS NULL
  `;
  // Reconcile by pair set difference. This computes eligibility once per
  // statement and avoids quadratic correlated anti-joins on fresh statistics.
  // Existing mirrors are scoped to the target period, whose offering IDs
  // are globally unique; the two sets are disjoint and audit each change.
  const existingTeachers = Prisma.sql`
    SELECT m."teacherId", m."academicOfferingId"
      FROM "TeacherOfferingAssignment" m
      JOIN "AcademicOffering" o ON o.id = m."academicOfferingId"
     WHERE o."academicPeriodId" = ${periodId}
  `;
  await tx.$executeRaw`
    WITH obsolete AS (
      ${existingTeachers}
      EXCEPT
      ${currentTeachers}
    ), changes AS (
      DELETE FROM "TeacherOfferingAssignment" m USING obsolete
       WHERE m."teacherId" = obsolete."teacherId"
         AND m."academicOfferingId" = obsolete."academicOfferingId"
       RETURNING m.id, jsonb_build_object('teacherId', m."teacherId",
         'academicOfferingId', m."academicOfferingId") AS before, NULL::jsonb AS after
    ) ${audit(actor, school, 'TeacherOfferingAssignment', 'DELETE')}`;
  await tx.$executeRaw`
    WITH missing AS (
      ${currentTeachers}
      EXCEPT
      ${existingTeachers}
    ), changes AS (
      INSERT INTO "TeacherOfferingAssignment" ("teacherId", "academicOfferingId")
      SELECT "teacherId", "academicOfferingId" FROM missing
      ON CONFLICT ("teacherId", "academicOfferingId") DO NOTHING
      RETURNING id, NULL::jsonb AS before,
        jsonb_build_object('teacherId', "teacherId", 'academicOfferingId', "academicOfferingId") AS after
    ) ${audit(actor, school, 'TeacherOfferingAssignment', 'CREATE')}`;
}
