/** Replay on an empty disposable DB migrated only through c38:
 * before <snapshot-file>, guarded test:integration:migrate, after <snapshot-file>.
 * Snapshot contains counts/digests, never the underlying account data. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';
import { assertIntegrationDatabase } from '../integration/assert-integration-database';
import { assertPrismaDisposableConnection } from '../helpers/assert-prisma-disposable-connection';
import { verifyDisposableConnections } from '../helpers/verify-disposable-connection';

async function main() {
  const [, , mode, filename] = process.argv;
  assert.ok(filename && ['before', 'after'].includes(mode));
  const target = assertIntegrationDatabase();
  await verifyDisposableConnections(target, [
    process.env.DATABASE_URL!,
    process.env.DATABASE_DIRECT_URL!,
    process.env.DATABASE_URL_TEST!,
  ]);
  await prisma.$transaction(
    async (tx) => {
      await assertPrismaDisposableConnection(tx, target);
      const constraints = await tx.$queryRaw<
        { conname: string; confdeltype: string; convalidated: boolean }[]
      >`SELECT conname::text, confdeltype::text, convalidated
         FROM pg_constraint WHERE contype='f' AND confrelid='"Institution"'::regclass
         ORDER BY conname`;
      assert.equal(constraints.length, 6);
      assert.ok(
        constraints.every(
          (c) =>
            c.convalidated &&
            c.confdeltype ===
              (mode === 'after'
                ? 'r'
                : c.conname === 'User_institutionId_fkey'
                  ? 'n'
                  : 'c'),
        ),
      );
      if (mode === 'before') {
        assert.equal(
          await tx.institution.count(),
          0,
          'Use an empty disposable DB',
        );
        const school = await tx.institution.create({
          data: { nombre: 'C39 Replay Sintético', slug: 'c39-replay' },
        });
        const staff = await tx.user.create({
          data: {
            institutionId: school.id,
            nombres: 'Secretaria',
            apellidos: 'Sintética',
            email: 'c39-replay-staff@test.edu',
            password: 'synthetic',
            role: 'SECRETARIA',
          },
        });
        const student = await tx.user.create({
          data: {
            institutionId: school.id,
            nombres: 'Estudiante',
            apellidos: 'Archivado',
            email: 'c39-replay-student@test.edu',
            password: 'synthetic',
            role: 'ESTUDIANTE',
            deletedAt: new Date(),
          },
        });
        const grade = await tx.grade.create({
          data: { institutionId: school.id, nombre: '10' },
        });
        const group = await tx.group.create({
          data: { institutionId: school.id, gradeId: grade.id, nombre: '10A' },
        });
        const subject = await tx.subject.create({
          data: { institutionId: school.id, nombre: 'Matemáticas' },
        });
        const period = await tx.academicPeriod.create({
          data: {
            institutionId: school.id,
            nombre: '2026',
            codigo: '2026',
            estado: 'CLOSED',
            fechaInicio: new Date('2026-01-01'),
            fechaFin: new Date('2026-11-30'),
          },
        });
        await tx.institutionGradingPolicy.create({
          data: { institutionId: school.id },
        });
        await tx.studentGroup.create({
          data: {
            groupId: group.id,
            studentId: student.id,
            academicPeriodId: period.id,
            status: 'WITHDRAWN',
            endedAt: new Date(),
            deletedAt: new Date(),
          },
        });
        await tx.studentAcademicRecord.create({
          data: {
            groupId: group.id,
            studentId: student.id,
            subjectId: subject.id,
            notaFinal: 4.7,
            updatedByTeacherId: staff.id,
          },
        });
      }
      const school = await tx.institution.findUniqueOrThrow({
        where: { slug: 'c39-replay' },
      });
      const where = { institutionId: school.id };
      const rows = {
        schools: [school],
        users: await tx.user.findMany({ where, orderBy: { id: 'asc' } }),
        grades: await tx.grade.findMany({ where, orderBy: { id: 'asc' } }),
        groups: await tx.group.findMany({ where, orderBy: { id: 'asc' } }),
        subjects: await tx.subject.findMany({ where, orderBy: { id: 'asc' } }),
        periods: await tx.academicPeriod.findMany({
          where,
          orderBy: { id: 'asc' },
        }),
        policies: await tx.institutionGradingPolicy.findMany({
          where,
          orderBy: { id: 'asc' },
        }),
        enrollments: await tx.studentGroup.findMany({
          where: { group: { institutionId: school.id } },
          orderBy: { id: 'asc' },
        }),
        records: await tx.studentAcademicRecord.findMany({
          where: { group: { institutionId: school.id } },
          orderBy: { id: 'asc' },
        }),
      };
      const count = Object.values(rows).reduce(
        (sum, table) => sum + table.length,
        0,
      );
      assert.equal(count, 10);
      const snapshot = {
        count,
        digest: createHash('sha256').update(JSON.stringify(rows)).digest('hex'),
      };
      if (mode === 'before') {
        writeFileSync(filename, JSON.stringify(snapshot), { mode: 0o600 });
        console.log(
          'Before: 10 synthetic rows, 5 CASCADE and 1 SET NULL validated FKs.',
        );
      } else {
        assert.deepEqual(
          snapshot,
          JSON.parse(readFileSync(filename, 'utf8')),
          'Existing rows changed',
        );
        console.log(
          'After: all 10 rows unchanged, all 6 validated FKs RESTRICT.',
        );
      }
    },
    { timeout: 15000 },
  );
}
void main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
