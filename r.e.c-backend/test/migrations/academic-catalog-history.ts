/** Run on a guarded, new disposable DB with migration history through
 * 20261230234000_recovery_setting_sequences. Run before <snapshot-file>, apply
 * guarded test:integration:migrate, run after <snapshot-file>. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { Prisma } from '@prisma/client';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';
import { assertIntegrationDatabase } from '../integration/assert-integration-database';
import { verifyDisposableConnections } from '../helpers/verify-disposable-connection';
import { seedCatalogDependencies } from '../helpers/academic-catalog-fixture';

const tables = [
  'Grade',
  'Group',
  'GradePerformance',
  'StudentAcademicRecord',
  'StudentGroup',
  'GroupSubject',
  'AcademicOffering',
  'TeacherAssignment',
  'StudyMaterial',
  'Syllabus',
  'GroupInfo',
  'Feedback',
  'WeeklyScheduleEntry',
  'ScheduleNote',
  'ScheduleEvent',
  'RecoveryRequest',
] as const;

async function snapshot() {
  // Fixed, code-owned identifier list. Digest full rows (including dates, null
  // fields and archived metadata), with deterministic ordering.
  return Promise.all(
    tables.map(async (table) => {
      const [row] = await prisma.$queryRaw<{ count: number; digest: string }[]>(
        Prisma.sql`SELECT count(*)::int AS count, md5(string_agg(to_jsonb(t)::text, ',' ORDER BY to_jsonb(t)::text)) AS digest FROM ${Prisma.raw('"' + table + '"')} t`,
      );
      return { table, ...row };
    }),
  );
}

async function fkActions() {
  return prisma.$queryRaw<
    { name: string; action: string; validated: boolean }[]
  >`
    SELECT conname AS name, confdeltype::text AS action, convalidated AS validated
    FROM pg_constraint WHERE contype='f'
      AND confrelid IN ('"Grade"'::regclass,'"Group"'::regclass)
    ORDER BY conname`;
}
async function main() {
  const [, , mode, filename] = process.argv;
  assert.ok(filename && ['before', 'after'].includes(mode));
  const target = assertIntegrationDatabase();
  await verifyDisposableConnections(target, [
    process.env.DATABASE_URL!,
    process.env.DATABASE_DIRECT_URL!,
    process.env.DATABASE_URL_TEST!,
  ]);
  await prisma.$connect();
  const fks = await fkActions();
  assert.equal(fks.length, 15);
  assert.ok(
    fks.every(
      (fk) => fk.validated && fk.action === (mode === 'before' ? 'c' : 'r'),
    ),
    'Unexpected FK state',
  );
  if (mode === 'before') {
    assert.equal(
      await prisma.institution.count(),
      0,
      'Use an empty disposable DB',
    );
    const school = await prisma.institution.create({
      data: { nombre: 'Colegio sintético', slug: 'catalog-history-upgrade' },
    });
    const grade = await prisma.grade.create({
      data: { institutionId: school.id, nombre: 'Décimo' },
    });
    const period = await prisma.academicPeriod.create({
      data: {
        institutionId: school.id,
        nombre: 'P1',
        codigo: 'P1',
        estado: 'CLOSED',
        fechaInicio: new Date('2026-01-01'),
        fechaFin: new Date('2026-03-31'),
      },
    });
    const subject = await prisma.subject.create({
      data: { institutionId: school.id, nombre: 'Materia' },
    });
    const student = await prisma.user.create({
      data: {
        institutionId: school.id,
        nombres: 'Alumno',
        apellidos: 'Sintético',
        email: 'alumno@catalog-upgrade.test',
        password: 'synthetic',
        role: 'ESTUDIANTE',
      },
    });
    const teacher = await prisma.user.create({
      data: {
        institutionId: school.id,
        nombres: 'Docente',
        apellidos: 'Sintético',
        email: 'docente@catalog-upgrade.test',
        password: 'synthetic',
        role: 'PROFESOR',
      },
    });
    const dependencies = await seedCatalogDependencies(prisma, {
      institutionId: school.id,
      gradeId: grade.id,
      periodId: period.id,
      subjectId: subject.id,
      studentId: student.id,
      teacherId: teacher.id,
    });
    assert.equal(dependencies.length, 14);
    const before = await snapshot();
    assert.equal(
      before.reduce((sum, row) => sum + row.count, 0),
      29,
    );
    writeFileSync(filename, JSON.stringify(before));
    console.log(
      'Before: 29 synthetic rows in 16 tables; all 15 FK actions CASCADE.',
    );
  } else {
    const after = await snapshot();
    assert.equal(
      JSON.stringify(after),
      readFileSync(filename, 'utf8'),
      'Existing rows changed',
    );
    const [index] = await prisma.$queryRaw<
      { indisvalid: boolean }[]
    >`SELECT indisvalid FROM pg_index WHERE indexrelid='"Group_gradeId_idx"'::regclass`;
    assert.equal(index.indisvalid, true);
    console.log(
      'After: all 29 rows unchanged, 15 validated RESTRICT FKs and valid gradeId index.',
    );
  }
}
void main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
