import { Prisma, RecoveryRequestStatus } from '@prisma/client';
import { uniqueActivePeriod } from '../common/academic-offering-write';
import {
  buildPaginatedResult,
  paginateParams,
} from '../common/dto/pagination.dto';
import {
  currentRecoveryRequestIds,
  recoveryRequestTenantWhere,
} from '../common/recovery-request-scope';
import type { PendingInboxQuery } from './dto';

export function pendingInSchool(school: number) {
  return {
    ...recoveryRequestTenantWhere(school),
    status: RecoveryRequestStatus.PENDING,
  } as const;
}

type Reference = { nombre: string; fechaInicio: Date; fechaFin: Date };

// Requests have no academicPeriodId. Compare timestamps only. Current
// enrollment/assignment is a separate fact, never proof of origin.
function dateBand(at: Date, period: Reference | null) {
  if (!period) return 'UNKNOWN';
  if (at < period.fechaInicio) return 'BEFORE';
  if (at > period.fechaFin) return 'AFTER';
  return 'WITHIN';
}

function dateFilter(band: PendingInboxQuery['band'], period: Reference | null) {
  if (!band) return Prisma.empty;
  if (!period) return Prisma.sql`AND FALSE`;
  if (band === 'BEFORE')
    return Prisma.sql`AND r."requestedAt" < ${period.fechaInicio}`;
  if (band === 'AFTER')
    return Prisma.sql`AND r."requestedAt" > ${period.fechaFin}`;
  return Prisma.sql`AND r."requestedAt" BETWEEN ${period.fechaInicio} AND ${period.fechaFin}`;
}

// Join each relation once for all terms. A literal match must not treat a
// percent sign or underscore in a name as a wildcard.
function searchFilter(q?: string) {
  const words = q?.trim().split(/\s+/).filter(Boolean);
  if (!words?.length) return Prisma.empty;
  const patterns = words.map(
    (word) => '%' + word.replace(/[\\%_]/g, '\\$&') + '%',
  );
  return Prisma.sql`AND concat_ws(' ', student.nombres, student.apellidos,
    teacher.nombres, teacher.apellidos, g.nombre, gr.nombre, s.nombre)
    ILIKE ALL(ARRAY[${Prisma.join(patterns)}]::text[])`;
}

// Same tenant boundary as recoveryRequestTenantWhere, including archived
// participants. Reapply the shared Prisma predicate before returning details.
function schoolScope(school: number) {
  return Prisma.sql`
    FROM "RecoveryRequest" r
    JOIN "Group" g ON g.id = r."groupId"
    JOIN "Grade" gr ON gr.id = g."gradeId"
    JOIN "Subject" s ON s.id = r."subjectId"
    JOIN "User" student ON student.id = r."studentId"
    JOIN "User" teacher ON teacher.id = r."teacherId"
    WHERE r."deletedAt" IS NULL AND r.status = 'PENDING'
      AND g."institutionId" = ${school} AND gr."institutionId" = ${school}
      AND s."institutionId" = ${school}
      AND student."institutionId" = ${school} AND teacher."institutionId" = ${school}
  `;
}

async function countPending(
  tx: Pick<Prisma.TransactionClient, '$queryRaw'>,
  scope: Prisma.Sql,
) {
  const [row] = await tx.$queryRaw<{ total: number }[]>`
    SELECT count(*)::int AS total ${scope}
  `;
  return row.total;
}

export function countSchoolPending(
  tx: Pick<Prisma.TransactionClient, '$queryRaw'>,
  school: number,
) {
  return countPending(tx, schoolScope(school));
}

export async function readPendingInbox(
  tx: Prisma.TransactionClient,
  school: number,
  query: PendingInboxQuery,
) {
  const periods = await tx.academicPeriod.findMany({
    where: { institutionId: school, estado: 'ACTIVE' },
    orderBy: { id: 'asc' },
    take: 2,
    select: { id: true, nombre: true, fechaInicio: true, fechaFin: true },
  });
  // Dates and current assignment must refer to the same unique period.
  const period = uniqueActivePeriod(periods) ?? null;
  const scope = Prisma.sql`
    ${schoolScope(school)}
    ${query.type ? Prisma.sql`AND r.type = ${query.type}::"RecoveryRequestType"` : Prisma.empty}
    ${dateFilter(query.band, period)}
    ${searchFilter(query.q)}
  `;
  const { page, limit } = paginateParams(query);
  const total = await countPending(tx, scope);
  // A response can remove the last pending item between page visits.
  const actualPage = Math.min(page, Math.max(1, Math.ceil(total / limit)));
  const ids = total
    ? await tx.$queryRaw<{ id: number }[]>`
      SELECT r.id ${scope}
      ORDER BY r."requestedAt", r.id
      LIMIT ${limit} OFFSET ${(actualPage - 1) * limit}
    `
    : [];
  const names = { nombres: true, apellidos: true };
  const rows = ids.length
    ? await tx.recoveryRequest.findMany({
        where: {
          ...pendingInSchool(school),
          id: { in: ids.map((row) => row.id) },
        },
        orderBy: [{ requestedAt: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          type: true,
          requestedAt: true,
          reason: true,
          teacher: { select: names },
          student: { select: names },
          group: {
            select: { nombre: true, grade: { select: { nombre: true } } },
          },
          subject: { select: { nombre: true } },
        },
      })
    : [];
  const current = period
    ? await currentRecoveryRequestIds(
        tx,
        school,
        rows.map((row) => row.id),
        period.id,
      )
    : new Set<number>();
  const data = rows.map((row) => ({
    ...row,
    band: dateBand(row.requestedAt, period),
    currentAssignment: current.has(row.id),
  }));
  return {
    ...buildPaginatedResult(data, total, actualPage, limit),
    period,
    checkedAt: new Date(),
  };
}
