/** Compare equivalent recovery eligibility checks and status aggregates on
 * a NEW guarded local integration DB. No real user data or remote services. */
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import {
  currentRecoveryRequestIds,
  recoveryRequestTenantWhere,
} from '../../src/common/recovery-request-scope';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';
import { assertIntegrationDatabase } from '../integration/assert-integration-database';
import { verifyDisposableConnections } from '../helpers/verify-disposable-connection';

async function timed<T>(fn: () => Promise<T>) {
  const start = performance.now();
  const value = await fn();
  return { value, ms: performance.now() - start };
}
const median = (times: number[]) =>
  [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)];
async function main() {
  const target = assertIntegrationDatabase();
  await verifyDisposableConnections(target, [
    process.env.DATABASE_URL!,
    process.env.DATABASE_DIRECT_URL!,
    process.env.DATABASE_URL_TEST!,
  ]);
  assert.equal(
    await prisma.recoveryRequest.count(),
    0,
    'Use a fresh disposable DB',
  );
  let targetSchool = 0,
    targetGroup = 0;
  for (let n = 0; n < 20; n++) {
    const institution = await prisma.institution.create({
      data: { nombre: `REC perf ${n}`, slug: `rec-perf-${n}` },
    });
    const institutionId = institution.id;
    const period = await prisma.academicPeriod.create({
      data: {
        institutionId,
        nombre: 'Actual',
        codigo: 'perf',
        tipo: 'TERM',
        estado: 'ACTIVE',
        fechaInicio: new Date('2026-01-01'),
        fechaFin: new Date('2027-12-31'),
      },
    });
    const grade = await prisma.grade.create({
      data: { institutionId, nombre: '10' },
    });
    const group = await prisma.group.create({
      data: { institutionId, gradeId: grade.id, nombre: '10A' },
    });
    const subject = await prisma.subject.create({
      data: { institutionId, nombre: 'Matemáticas' },
    });
    const teacher = await prisma.user.create({
      data: {
        institutionId,
        role: 'PROFESOR',
        email: `perf.teacher.${n}@test.edu`,
        nombres: 'Sintético',
        apellidos: 'Docente',
        password: 'not-a-login',
      },
    });
    const students = await prisma.user.createManyAndReturn({
      data: Array.from({ length: 50 }, (_, i) => ({
        institutionId,
        role: 'ESTUDIANTE',
        email: `perf.student.${n}.${i}@test.edu`,
        nombres: 'Sintético',
        apellidos: String(i),
        password: 'not-a-login',
      })),
      select: { id: true },
    });
    await prisma.groupSubject.create({
      data: {
        groupId: group.id,
        subjectId: subject.id,
        academicPeriodId: period.id,
      },
    });
    await prisma.teacherAssignment.create({
      data: { groupId: group.id, subjectId: subject.id, teacherId: teacher.id },
    });
    await prisma.studentGroup.createMany({
      data: students.map((student) => ({
        studentId: student.id,
        groupId: group.id,
        academicPeriodId: period.id,
      })),
    });
    await prisma.recoveryRequest.createMany({
      data: students.flatMap((student) =>
        Array.from({ length: 10 }, (_, i) => ({
          studentId: student.id,
          teacherId: teacher.id,
          groupId: group.id,
          subjectId: subject.id,
          reason: 'Fixture sintético',
          status: i % 2 ? 'PENDING' : 'COMPLETED',
          finalScore: i % 2 ? null : 4,
        })),
      ),
    });
    if (n === 0) {
      targetSchool = institutionId;
      targetGroup = group.id;
    }
  }
  const where = {
    ...recoveryRequestTenantWhere(targetSchool),
    groupId: targetGroup,
  };
  const ids = (
    await prisma.recoveryRequest.findMany({
      where,
      select: { id: true },
      orderBy: { id: 'desc' },
      take: 20,
    })
  ).map((r) => r.id);
  const perRecord = async () => {
    const result: number[] = [];
    for (const id of ids)
      if ((await currentRecoveryRequestIds(prisma, targetSchool, [id])).has(id))
        result.push(id);
    return result.sort((a, b) => a - b);
  };
  const batch = async () =>
    [...(await currentRecoveryRequestIds(prisma, targetSchool, ids))].sort(
      (a, b) => a - b,
    );
  const threeCounts = async () => {
    const [total, byStatus, approved] = await Promise.all([
      prisma.recoveryRequest.count({ where }),
      prisma.recoveryRequest.groupBy({
        where,
        by: ['status'],
        _count: { _all: true },
      }),
      prisma.recoveryRequest.count({
        where: { ...where, status: { in: ['APPROVED', 'COMPLETED'] } },
      }),
    ]);
    return {
      total,
      approved,
      byStatus: Object.fromEntries(
        byStatus.map((r) => [r.status, r._count._all]),
      ),
    };
  };
  const oneGroup = async () => {
    const byStatus = await prisma.recoveryRequest.groupBy({
      where,
      by: ['status'],
      _count: { _all: true },
    });
    return {
      total: byStatus.reduce((n, r) => n + r._count._all, 0),
      approved: byStatus
        .filter((r) => r.status === 'APPROVED' || r.status === 'COMPLETED')
        .reduce((n, r) => n + r._count._all, 0),
      byStatus: Object.fromEntries(
        byStatus.map((r) => [r.status, r._count._all]),
      ),
    };
  };
  assert.deepEqual(await perRecord(), await batch());
  assert.deepEqual(await threeCounts(), await oneGroup());
  const samples: {
    individual: number[];
    batch: number[];
    three: number[];
    one: number[];
  } = { individual: [], batch: [], three: [], one: [] };
  for (let i = 0; i < 7; i++) {
    const a = await timed(perRecord),
      b = await timed(batch),
      c = await timed(threeCounts),
      d = await timed(oneGroup);
    assert.deepEqual(a.value, b.value);
    assert.deepEqual(c.value, d.value);
    samples.individual.push(a.ms);
    samples.batch.push(b.ms);
    samples.three.push(c.ms);
    samples.one.push(d.ms);
  }
  console.log(
    JSON.stringify(
      {
        schools: 20,
        requests: await prisma.recoveryRequest.count(),
        targetRequests: 500,
        page: ids.length,
        checksPreserved: await batch(),
        status: await oneGroup(),
        medianMs: {
          individual: median(samples.individual),
          batch: median(samples.batch),
          threeCounts: median(samples.three),
          oneGroup: median(samples.one),
        },
        samples,
      },
      null,
      2,
    ),
  );
}
void main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
