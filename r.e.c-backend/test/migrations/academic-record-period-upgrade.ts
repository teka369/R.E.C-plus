/**
 * Manual migration regression on a NEW disposable integration database.
 * Apply all migrations through 20261230122300_user_auth_version first.
 * Run with "before <snapshot-file>", apply the new migration using the
 * normal guarded integration deploy, then run "after <snapshot-file>".
 * The fixture contains only synthetic data. Never use a real school DB.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';
import { assertIntegrationDatabase } from '../integration/assert-integration-database';
import { verifyDisposableConnections } from '../helpers/verify-disposable-connection';

const normalize = (value: unknown) => JSON.parse(JSON.stringify(value));
const migrationPath = resolve(
  __dirname,
  '../../prisma/migrations/20261230193000_academic_record_per_offering/migration.sql',
);

async function before(snapshotPath: string) {
  // A previously populated test database is not the intended fixture.
  // Historical migrations may seed a default institution, but not test grades.
  assert.equal(await prisma.studentAcademicRecord.count(), 0);
  assert.equal(
    await prisma.institution.count({ where: { slug: 'migration-test' } }),
    0,
  );
  const inst = await prisma.institution.create({
    data: { nombre: 'Migration test', slug: 'migration-test' },
  });
  const grade = await prisma.grade.create({
    data: { institutionId: inst.id, nombre: 'G' },
  });
  const group = await prisma.group.create({
    data: { institutionId: inst.id, nombre: 'G1', gradeId: grade.id },
  });
  const [subject, other, wrongSubject] = await Promise.all(
    ['S1', 'S2', 'S3'].map((nombre) =>
      prisma.subject.create({ data: { institutionId: inst.id, nombre } }),
    ),
  );
  const user = await prisma.user.create({
    data: {
      institutionId: inst.id,
      nombres: 'Test',
      apellidos: 'User',
      email: 'migration@example.test',
      password: 'not-a-real-password',
      role: 'ESTUDIANTE',
    },
  });
  const oldPeriod = await prisma.academicPeriod.create({
    data: {
      institutionId: inst.id,
      nombre: 'Old',
      codigo: 'old',
      estado: 'CLOSED',
      fechaInicio: new Date('2025-01-01'),
      fechaFin: new Date('2025-12-31'),
    },
  });
  const newPeriod = await prisma.academicPeriod.create({
    data: {
      institutionId: inst.id,
      nombre: 'New',
      codigo: 'new',
      estado: 'ACTIVE',
      fechaInicio: new Date('2026-01-01'),
      fechaFin: new Date('2026-12-31'),
    },
  });
  const createOffering = (academicPeriodId: number) =>
    prisma.academicOffering.create({
      data: { groupId: group.id, subjectId: subject.id, academicPeriodId },
    });
  const oldOffering = await createOffering(oldPeriod.id);
  const newOffering = await createOffering(newPeriod.id);
  const oldEnrollment = await prisma.studentGroup.create({
    data: {
      studentId: user.id,
      groupId: group.id,
      academicPeriodId: oldPeriod.id,
      status: 'CLOSED',
    },
  });
  const evaluation = await prisma.academicEvaluation.create({
    data: { academicOfferingId: oldOffering.id, titulo: 'Old grade', orden: 1 },
  });
  const oldGrade = await prisma.evaluationGrade.create({
    data: {
      academicEvaluationId: evaluation.id,
      studentGroupId: oldEnrollment.id,
      nota: 3.2,
    },
  });
  const context = {
    studentId: user.id,
    groupId: group.id,
    subjectId: subject.id,
  };
  const old = await prisma.studentAcademicRecord.create({
    data: { ...context, academicOfferingId: oldOffering.id, notaFinal: 3.2 },
  });
  const legacy = await prisma.studentAcademicRecord.create({
    data: { ...context, subjectId: other.id, notaFinal: 1.5 },
  });
  await assert.rejects(
    prisma.studentAcademicRecord.create({
      data: { ...context, academicOfferingId: newOffering.id, notaFinal: 4.5 },
    }),
    { code: 'P2002' },
  );

  // Previous schema permitted a wrong subject for a linked offering.
  // The migration must reject that inconsistency without changing rows.
  const wrong = await prisma.studentAcademicRecord.create({
    data: {
      ...context,
      subjectId: wrongSubject.id,
      academicOfferingId: oldOffering.id,
      notaFinal: 2,
    },
  });
  const pg = new Client({
    connectionString: process.env.DATABASE_URL_TEST!,
    connectionTimeoutMillis: 5000,
    statement_timeout: 5000,
  });
  await pg.connect();
  try {
    await assert.rejects(
      pg.query(readFileSync(migrationPath, 'utf8')),
      /context inconsistent/,
    );
    await pg.query('ROLLBACK');
  } finally {
    await pg.end();
  }
  assert.deepEqual(
    await prisma.studentAcademicRecord.findUnique({ where: { id: wrong.id } }),
    wrong,
  );
  await prisma.studentAcademicRecord.delete({ where: { id: wrong.id } });
  writeFileSync(
    snapshotPath,
    JSON.stringify({ old, legacy, oldGrade, context, newOffering }),
    { mode: 0o600, flag: 'wx' },
  );
  console.log(
    'Previous schema rejects second period; invalid offering context detected, fixture retained.',
  );
}

async function after(snapshotPath: string) {
  const f = JSON.parse(readFileSync(snapshotPath, 'utf8'));
  assert.deepEqual(
    normalize(
      await prisma.studentAcademicRecord.findUnique({
        where: { id: f.old.id },
      }),
    ),
    f.old,
  );
  assert.deepEqual(
    normalize(
      await prisma.studentAcademicRecord.findUnique({
        where: { id: f.legacy.id },
      }),
    ),
    f.legacy,
  );
  assert.deepEqual(
    normalize(
      await prisma.evaluationGrade.findUnique({ where: { id: f.oldGrade.id } }),
    ),
    f.oldGrade,
  );
  const current = await prisma.studentAcademicRecord.create({
    data: {
      ...f.context,
      academicOfferingId: f.newOffering.id,
      notaFinal: 4.5,
    },
  });
  assert.equal(current.notaFinal, 4.5);
  await assert.rejects(
    prisma.studentAcademicRecord.create({
      data: { ...f.context, academicOfferingId: f.newOffering.id },
    }),
    { code: 'P2002' },
  );
  await assert.rejects(
    prisma.academicOffering.delete({ where: { id: f.old.academicOfferingId } }),
    { code: 'P2003' },
  );
  console.log(
    'Upgrade preserves original records and grades exactly; new period coexists, duplicates and offering deletion rejected.',
  );
}

async function main() {
  const [mode, snapshot] = process.argv.slice(2);
  if ((mode !== 'before' && mode !== 'after') || !snapshot)
    throw new Error('Usage: before|after <snapshot-file>');
  const target = assertIntegrationDatabase();
  await verifyDisposableConnections(target, [
    process.env.DATABASE_URL!,
    process.env.DATABASE_DIRECT_URL!,
    process.env.DATABASE_URL_TEST!,
  ]);
  await (mode === 'before' ? before(snapshot) : after(snapshot));
}

void main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
