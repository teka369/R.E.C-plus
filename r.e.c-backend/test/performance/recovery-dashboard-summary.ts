/** Compare the previous dashboard's actual per-group page fetches against
 * the new bounded summary. Results have intentionally different accuracy:
 * the old caller discards pagination. Guarded local DB, synthetic only. */
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { PrismaService } from '../../src/prisma/prisma.service';
import { AuditContextService } from '../../src/common/audit-context.service';
import { RecoveryService } from '../../src/recovery/recovery.service';
import { UserRole } from '../../src/users/dto/user-role.enum';
import { Actor } from '../../src/common/tenant';
import { assertIntegrationDatabase } from '../integration/assert-integration-database';
import { verifyDisposableConnections } from '../helpers/verify-disposable-connection';

const SCHOOLS = 20;
const GROUPS = 12;
const STUDENTS = 5;
const REQUESTS = 6;
const date = (days: number) => new Date(Date.now() + days * 86_400_000);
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
      'Use a fresh disposable DB',
    );
    let actor: Actor | undefined;
    let groupIds: number[] = [];
    for (let n = 0; n < SCHOOLS; n++) {
      const school = await prisma.institution.create({
        data: { nombre: `REC resumen ${n}`, slug: `rec35-summary-${n}` },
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
      const subject = await prisma.subject.create({
        data: { institutionId, nombre: 'Matemáticas' },
      });
      const teacher = await prisma.user.create({
        data: {
          institutionId,
          role: 'PROFESOR',
          email: `rec35.teacher.${n}@test.edu`,
          nombres: 'Docente',
          apellidos: 'Sintético',
          password: 'not-a-login',
        },
      });
      const groups = await prisma.group.createManyAndReturn({
        data: Array.from({ length: GROUPS }, (_, i) => ({
          institutionId,
          gradeId: grade.id,
          nombre: `10-${i}`,
        })),
        select: { id: true },
      });
      await prisma.groupSubject.createMany({
        data: groups.map((g) => ({
          groupId: g.id,
          subjectId: subject.id,
          academicPeriodId: period.id,
        })),
      });
      await prisma.teacherAssignment.createMany({
        data: groups.map((g) => ({
          groupId: g.id,
          subjectId: subject.id,
          teacherId: teacher.id,
        })),
      });
      for (let g = 0; g < groups.length; g++) {
        const groupId = groups[g].id;
        const students = await prisma.user.createManyAndReturn({
          data: Array.from({ length: STUDENTS }, (_, i) => ({
            institutionId,
            role: 'ESTUDIANTE',
            email: `rec35.student.${n}.${g}.${i}@test.edu`,
            nombres: 'Alumno',
            apellidos: String(i),
            password: 'not-a-login',
          })),
          select: { id: true },
        });
        await prisma.studentGroup.createMany({
          data: students.map((st) => ({
            studentId: st.id,
            groupId,
            academicPeriodId: period.id,
          })),
        });
        await prisma.recoveryRequest.createMany({
          data: students.flatMap((st) =>
            Array.from({ length: REQUESTS }, () => ({
              studentId: st.id,
              teacherId: teacher.id,
              groupId,
              subjectId: subject.id,
              reason: 'Datos sintéticos',
            })),
          ),
        });
      }
      if (n === 0) {
        actor = { userId: teacher.id, role: UserRole.PROFESOR, institutionId };
        groupIds = groups.map((g) => g.id);
      }
    }
    assert.ok(actor);
    const scope = actor;
    const service = new RecoveryService(
      prisma,
      { emitToUser: () => Promise.resolve() } as never,
      { sendToTokens: () => Promise.resolve() } as never,
      audit,
    );
    const old = async () => {
      const begin = performance.now();
      const pages = await Promise.all(
        groupIds.map((groupId) => service.listGroupRequests(scope, groupId)),
      );
      const count = pages.reduce((sum, p) => sum + p.data.length, 0);
      return {
        ms: performance.now() - begin,
        count,
        bytes: Buffer.byteLength(JSON.stringify(pages)),
      };
    };
    const summary = async () => {
      const begin = performance.now();
      const result = await service.dashboardSummary(scope);
      return {
        ms: performance.now() - begin,
        count: result.currentPending,
        bytes: Buffer.byteLength(JSON.stringify(result)),
        preview: result.pendingPreview.length,
      };
    };
    await old();
    await summary();
    const previous: Awaited<ReturnType<typeof old>>[] = [],
      next: Awaited<ReturnType<typeof summary>>[] = [];
    for (let i = 0; i < 7; i++) {
      if (i % 2) {
        next.push(await summary());
        previous.push(await old());
      } else {
        previous.push(await old());
        next.push(await summary());
      }
    }
    assert.ok(previous.every((v) => v.count === GROUPS * 20));
    assert.ok(
      next.every(
        (v) => v.count === GROUPS * STUDENTS * REQUESTS && v.preview === 4,
      ),
    );
    const median = (values: number[]) =>
      [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
    console.log(
      JSON.stringify(
        {
          schools: SCHOOLS,
          groupsPerSchool: GROUPS,
          requestsPerGroup: STUDENTS * REQUESTS,
          requestsTotal: SCHOOLS * GROUPS * STUDENTS * REQUESTS,
          requestedPagesBefore: GROUPS,
          summaryRequestsAfter: 1,
          previous: {
            count: previous[0].count,
            medianMs: median(previous.map((x) => x.ms)),
            medianJsonBytes: median(previous.map((x) => x.bytes)),
          },
          summary: {
            count: next[0].count,
            medianMs: median(next.map((x) => x.ms)),
            medianJsonBytes: median(next.map((x) => x.bytes)),
            preview: 4,
          },
          samples: 7,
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
