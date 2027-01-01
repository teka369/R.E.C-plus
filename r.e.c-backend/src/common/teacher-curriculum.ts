import { Prisma } from '@prisma/client';

/**
 * An operational teacher assignment requires the actual (group, subject)
 * curriculum link, not a legacy offering pointer or two independent IN lists.
 * The same-school checks are explicit even for a platform-wide reader.
 * Preserve bad legacy rows for diagnosis; never use them as grants.
 */
export function teacherCurriculumScope(school?: number) {
  return Prisma.sql`
    FROM "TeacherAssignment" a
    JOIN "User" u ON u.id = a."teacherId"
    JOIN "Group" g ON g.id = a."groupId"
    JOIN "Grade" gr ON gr.id = g."gradeId"
    JOIN "Subject" s ON s.id = a."subjectId"
    JOIN "Institution" i ON i.id = g."institutionId"
    LEFT JOIN "GroupSubject" gs
      ON gs."groupId" = a."groupId" AND gs."subjectId" = a."subjectId" AND gs."isActive"
    WHERE u."institutionId" = g."institutionId"
      AND gr."institutionId" = g."institutionId"
      AND s."institutionId" = g."institutionId"
      AND u.role = 'PROFESOR' AND u."deletedAt" IS NULL AND s."deletedAt" IS NULL
      AND i.activa AND i."deletedAt" IS NULL
      ${school === undefined ? Prisma.empty : Prisma.sql`AND g."institutionId" = ${school}`}
  `;
}

type AssignmentRow = {
  id: number;
  groupId: number;
  subjectId: number;
  curriculumActive: boolean;
};

export function readTeacherCurriculum(
  db: Pick<Prisma.TransactionClient, '$queryRaw'>,
  school: number,
  teacherId: number,
  filter: {
    groupId?: number;
    gradeId?: number;
    subjectId?: number;
    groupIds?: number[];
    includeInactive?: boolean;
  } = {},
) {
  if (filter.groupIds?.length === 0)
    return Promise.resolve<AssignmentRow[]>([]);
  return db.$queryRaw<AssignmentRow[]>`
    SELECT a.id, a."groupId", a."subjectId", (gs.id IS NOT NULL) AS "curriculumActive"
    ${teacherCurriculumScope(school)}
    AND a."teacherId" = ${teacherId}
    ${filter.groupIds === undefined ? Prisma.empty : Prisma.sql`AND a."groupId" IN (${Prisma.join(filter.groupIds)})`}
    ${filter.groupId === undefined ? Prisma.empty : Prisma.sql`AND a."groupId" = ${filter.groupId}`}
    ${filter.gradeId === undefined ? Prisma.empty : Prisma.sql`AND g."gradeId" = ${filter.gradeId}`}
    ${filter.subjectId === undefined ? Prisma.empty : Prisma.sql`AND a."subjectId" = ${filter.subjectId}`}
    ${filter.includeInactive ? Prisma.empty : Prisma.sql`AND gs.id IS NOT NULL`}
    ORDER BY a.id
  `;
}

/** A scope check should return a boolean, not download the teacher's roster. */
export async function hasTeacherCurriculum(
  db: Pick<Prisma.TransactionClient, '$queryRaw'>,
  school: number,
  teacherId: number,
  filter: { groupId?: number; subjectId?: number; gradeId?: number },
) {
  const [row] = await db.$queryRaw<{ allowed: boolean }[]>`
    SELECT EXISTS (SELECT 1
      ${teacherCurriculumScope(school)}
      AND a."teacherId" = ${teacherId} AND gs.id IS NOT NULL
      ${filter.groupId === undefined ? Prisma.empty : Prisma.sql`AND a."groupId" = ${filter.groupId}`}
      ${filter.subjectId === undefined ? Prisma.empty : Prisma.sql`AND a."subjectId" = ${filter.subjectId}`}
      ${filter.gradeId === undefined ? Prisma.empty : Prisma.sql`AND g."gradeId" = ${filter.gradeId}`}
    ) AS allowed
  `;
  return row?.allowed === true;
}
