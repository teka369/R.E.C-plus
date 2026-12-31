/** Compare actual RecoveryService activity writes on a fresh guarded DB.
 * Same pool/workload, distinct requests: common teacher lock vs distributed
 * institutions. Synthetic only; does not estimate production throughput. */
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { PrismaService } from '../../src/prisma/prisma.service';
import { AuditContextService } from '../../src/common/audit-context.service';
import { RecoveryService } from '../../src/recovery/recovery.service';
import { UserRole } from '../../src/users/dto/user-role.enum';
import { Actor } from '../../src/common/tenant';
import { assertIntegrationDatabase } from '../integration/assert-integration-database';
import { verifyDisposableConnections } from '../helpers/verify-disposable-connection';

const N = 12;
const date = (days: number) => new Date(Date.now() + days * 86_400_000);
type Target = { actor: Actor; requestId: number };

async function main() {
  const target = assertIntegrationDatabase();
  await verifyDisposableConnections(target, [
    process.env.DATABASE_URL!,
    process.env.DATABASE_DIRECT_URL!,
    process.env.DATABASE_URL_TEST!,
  ]);
  const audit = new AuditContextService();
  const prisma = new PrismaService(audit);
  await prisma.onModuleInit();
  try {
    assert.equal(
      await prisma.recoveryRequest.count(),
      0,
      'Fresh guarded database required',
    );
    const matrix: Target[][] = [];
    for (let n = 0; n < N; n++) {
      const school = await prisma.institution.create({
        data: { nombre: `Prueba rec34 ${n}`, slug: `rec34-lock-${n}` },
      });
      const institutionId = school.id;
      const period = await prisma.academicPeriod.create({
        data: {
          institutionId,
          nombre: 'Actual',
          codigo: 'perf',
          tipo: 'TERM',
          estado: 'ACTIVE',
          fechaInicio: date(-30),
          fechaFin: date(30),
        },
      });
      await prisma.recoveryConfig.create({
        data: {
          academicPeriodId: period.id,
          startAt: date(-1),
          endAt: date(1),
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
          email: `rec34.teacher.${n}@test.edu`,
          nombres: 'Docente',
          apellidos: 'Sintético',
          password: 'not-a-login',
        },
      });
      const students = await prisma.user.createManyAndReturn({
        data: Array.from({ length: N }, (_, i) => ({
          institutionId,
          role: 'ESTUDIANTE',
          email: `rec34.student.${n}.${i}@test.edu`,
          nombres: 'Alumno',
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
        data: {
          groupId: group.id,
          subjectId: subject.id,
          teacherId: teacher.id,
        },
      });
      await prisma.studentGroup.createMany({
        data: students.map((student) => ({
          studentId: student.id,
          groupId: group.id,
          academicPeriodId: period.id,
        })),
      });
      const requests = await prisma.recoveryRequest.createManyAndReturn({
        data: students.map((student) => ({
          studentId: student.id,
          teacherId: teacher.id,
          groupId: group.id,
          subjectId: subject.id,
          reason: 'Solo fixture',
          status: 'APPROVED' as const,
        })),
        select: { id: true },
      });
      matrix.push(
        requests.map((r) => ({
          actor: { userId: teacher.id, role: UserRole.PROFESOR, institutionId },
          requestId: r.id,
        })),
      );
    }
    // Actual service's notifications persist in the disposable DB; external
    // Socket/Firebase deliveries are intentionally no-ops.
    const service = new RecoveryService(
      prisma,
      { emitToUser: () => Promise.resolve() } as never,
      { sendToTokens: () => Promise.resolve() } as never,
      audit,
    );
    const same = matrix[0];
    const distributed = matrix.map((school) => school[0]);
    async function run(targets: Target[]) {
      const times: number[] = [];
      const start = performance.now();
      // Six concurrent writes at a time, no database/network fixture outside machine.
      for (let i = 0; i < targets.length; i += 6) {
        await Promise.all(
          targets.slice(i, i + 6).map(async (t) => {
            const begin = performance.now();
            const saved = await service.createActivity(t.actor, t.requestId, {
              title: 'Actividad de prueba',
              description: 'Contenido sintético',
              activityType: 'HOMEWORK',
              dueAt: date(2).toISOString(),
            });
            assert.equal(saved.requestId, t.requestId);
            times.push(performance.now() - begin);
          }),
        );
      }
      return { elapsedMs: performance.now() - start, times };
    }
    // One warmup in each topology, then five alternated samples.
    await run(same);
    await run(distributed);
    const results = {
      same: [] as Awaited<ReturnType<typeof run>>[],
      distributed: [] as Awaited<ReturnType<typeof run>>[],
    };
    for (let n = 0; n < 5; n++) {
      if (n % 2) {
        results.distributed.push(await run(distributed));
        results.same.push(await run(same));
      } else {
        results.same.push(await run(same));
        results.distributed.push(await run(distributed));
      }
    }
    const percentile = (values: number[], p: number) =>
      [...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1];
    const summarize = (rows: Awaited<ReturnType<typeof run>>[]) => ({
      elapsedMedianMs: percentile(
        rows.map((x) => x.elapsedMs),
        0.5,
      ),
      p50Ms: percentile(
        rows.flatMap((x) => x.times),
        0.5,
      ),
      p95Ms: percentile(
        rows.flatMap((x) => x.times),
        0.95,
      ),
      samples: rows.length * N,
    });
    const expected = N * 12;
    assert.equal(await prisma.recoveryActivity.count(), expected);
    assert.equal(
      await prisma.auditLog.count({
        where: { tableName: 'RecoveryActivity', action: 'CREATE' },
      }),
      expected,
    );
    console.log(
      JSON.stringify(
        {
          schools: N,
          studentsPerSchool: N,
          requestsPerRun: N,
          concurrency: 6,
          totalWrites: expected,
          sameTeacher: summarize(results.same),
          distributedSchools: summarize(results.distributed),
        },
        null,
        2,
      ),
    );
  } finally {
    await prisma.onModuleDestroy();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
