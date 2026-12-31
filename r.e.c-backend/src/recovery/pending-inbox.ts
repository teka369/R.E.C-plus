import { Prisma, RecoveryRequestStatus } from '@prisma/client';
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

function dateFilter(
  band: PendingInboxQuery['band'],
  period: Reference | null,
): Prisma.RecoveryRequestWhereInput {
  if (!band) return {};
  if (!period) return { id: { in: [] } };
  if (band === 'BEFORE') return { requestedAt: { lt: period.fechaInicio } };
  if (band === 'AFTER') return { requestedAt: { gt: period.fechaFin } };
  return { requestedAt: { gte: period.fechaInicio, lte: period.fechaFin } };
}

function matchWord(word: string): Prisma.RecoveryRequestWhereInput {
  // Prisma's case-insensitive contains uses PostgreSQL ILIKE.
  const text = {
    contains: word.replace(/[\\%_]/g, '\\$&'),
    mode: Prisma.QueryMode.insensitive,
  };
  return {
    OR: [
      { student: { nombres: text } },
      { student: { apellidos: text } },
      { teacher: { nombres: text } },
      { teacher: { apellidos: text } },
      { group: { nombre: text } },
      { group: { grade: { nombre: text } } },
      { subject: { nombre: text } },
    ],
  };
}

export async function readPendingInbox(
  tx: Prisma.TransactionClient,
  school: number,
  query: PendingInboxQuery,
) {
  const period = await tx.academicPeriod.findFirst({
    where: { institutionId: school, estado: 'ACTIVE' },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { id: true, nombre: true, fechaInicio: true, fechaFin: true },
  });
  const words = query.q?.trim().split(/\s+/).filter(Boolean) ?? [];
  const where: Prisma.RecoveryRequestWhereInput = {
    ...pendingInSchool(school),
    ...(query.type ? { type: query.type } : {}),
    ...dateFilter(query.band, period),
    AND: words.map(matchWord),
  };
  const { page, limit } = paginateParams(query);
  const total = await tx.recoveryRequest.count({ where });
  // The last pending item on a page may have been answered since the last read.
  const actualPage = Math.min(page, Math.max(1, Math.ceil(total / limit)));
  const names = { nombres: true, apellidos: true };
  const rows = total
    ? await tx.recoveryRequest.findMany({
        where,
        orderBy: [{ requestedAt: 'asc' }, { id: 'asc' }],
        skip: (actualPage - 1) * limit,
        take: limit,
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
