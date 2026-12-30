/**
 * Manual replay/plan regression on a NEW disposable integration database.
 * Apply migrations through 20261230193000_academic_record_per_offering first.
 * Run "before <snapshot-file>", apply the new migration via guarded
 * test:integration:migrate, then run "after <snapshot-file>".
 * Only synthetic schools, teachers, groups and subjects; never a real DB.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { Prisma } from '@prisma/client';
import { teacherCurriculumScope } from '../../src/common/teacher-curriculum';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';
import { assertIntegrationDatabase } from '../integration/assert-integration-database';
import { verifyDisposableConnections } from '../helpers/verify-disposable-connection';

const indexName = 'TeacherAssignment_groupId_subjectId_teacherId_idx';
type LoadRow = {
  teacherId: number;
  teacherName: string;
  assignmentCount: number;
};
type Digest = { total: number; digest: string | null };
type IndexState = {
  indisvalid: boolean;
  indisready: boolean;
  definition: string;
};
type Plan = {
  'Node Type': string;
  'Index Name'?: string;
  'Shared Hit Blocks'?: number;
  'Shared Read Blocks'?: number;
  Plans?: Plan[];
};
type ExplainResult = { Plan: Plan; 'Execution Time': number };
type Snapshot = { school: number; digest: Digest; rows: LoadRow[] };

const loadQuery = (school: number) => Prisma.sql`
  SELECT a."teacherId", trim(concat_ws(' ',u.nombres,u.apellidos)) AS "teacherName",
         count(*)::int AS "assignmentCount"
  ${teacherCurriculumScope(school)}
  AND gs.id IS NOT NULL
  GROUP BY a."teacherId",u.nombres,u.apellidos
  ORDER BY "assignmentCount" DESC,a."teacherId" ASC LIMIT 8
`;

async function indexState() {
  const [index] = await prisma.$queryRaw<IndexState[]>`
    SELECT i.indisvalid,i.indisready,pg_get_indexdef(i.indexrelid) AS definition
      FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid
      JOIN pg_namespace n ON n.oid=c.relnamespace
     WHERE c.relname=${indexName} AND n.nspname='public'
  `;
  return index;
}

async function assignmentsDigest() {
  const [digest] = await prisma.$queryRaw<Digest[]>`
    SELECT count(*)::int AS total,
      md5(string_agg(concat_ws(':',id,"teacherId","groupId","subjectId",
        coalesce("academicOfferingId",0), "createdAt"),',' ORDER BY id)) AS digest
    FROM "TeacherAssignment"
  `;
  return digest;
}

function indexesOnPlan(plan: Plan): string[] {
  return [
    ...(plan['Index Name'] ? [plan['Index Name']] : []),
    ...(plan.Plans ?? []).flatMap(indexesOnPlan),
  ];
}

async function measure(school: number, label: string) {
  const samples: number[] = [];
  let last: ExplainResult | undefined;
  for (let i = 0; i < 5; i++) {
    const result = await prisma.$queryRaw<{ 'QUERY PLAN': ExplainResult[] }[]>(
      Prisma.sql`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${loadQuery(school)}`,
    );
    last = result[0]['QUERY PLAN'][0];
    samples.push(last['Execution Time']);
  }
  assert.ok(last);
  console.log(
    JSON.stringify({
      label,
      samplesMs: samples,
      medianMs: [...samples].sort((a, b) => a - b)[2],
      sharedHits: last.Plan['Shared Hit Blocks'],
      sharedReads: last.Plan['Shared Read Blocks'],
      indexes: indexesOnPlan(last.Plan),
    }),
  );
  return prisma.$queryRaw<LoadRow[]>(loadQuery(school));
}

async function before(path: string) {
  assert.equal(await indexState(), undefined);
  assert.equal(await prisma.teacherAssignment.count(), 0);
  assert.equal(
    await prisma.institution.count({
      where: { slug: { startsWith: 'synthetic-index-' } },
    }),
    0,
  );
  let school = 0;
  for (let i = 0; i < 40; i++) {
    const inst = await prisma.institution.create({
      data: {
        nombre: `Synthetic index school ${i}`,
        slug: `synthetic-index-${i}`,
      },
    });
    if (i === 0) school = inst.id;
    const grade = await prisma.grade.create({
      data: { institutionId: inst.id, nombre: 'Synthetic' },
    });
    const groups = await prisma.group.createManyAndReturn({
      data: Array.from({ length: i === 0 ? 100 : 50 }, (_, j) => ({
        institutionId: inst.id,
        gradeId: grade.id,
        nombre: `Group ${j}`,
      })),
    });
    const subjects = await prisma.subject.createManyAndReturn({
      data: Array.from({ length: 10 }, (_, j) => ({
        institutionId: inst.id,
        nombre: `Subject ${j}`,
      })),
    });
    const teachers = await prisma.user.createManyAndReturn({
      data: Array.from({ length: i === 0 ? 105 : 30 }, (_, j) => ({
        institutionId: inst.id,
        nombres: 'Synthetic',
        apellidos: `Teacher ${j}`,
        email: `synthetic-index-${i}-${j}@example.test`,
        password: 'fixture-not-for-login',
        role: 'PROFESOR' as const,
      })),
    });
    const pairs = groups.flatMap((g) =>
      subjects.map((s) => ({ groupId: g.id, subjectId: s.id })),
    );
    await prisma.groupSubject.createMany({ data: pairs });
    await prisma.teacherAssignment.createMany({
      data: pairs.map((p, j) => ({
        ...p,
        teacherId: teachers[j % teachers.length].id,
      })),
    });
  }
  await prisma.$executeRaw`ANALYZE`;
  const digest = await assignmentsDigest();
  assert.equal(digest.total, 20500);
  const rows = await measure(school, 'previous schema');
  assert.equal(rows.length, 8);
  const snapshot: Snapshot = { school, digest, rows };
  writeFileSync(path, JSON.stringify(snapshot, null, 2));
}

async function after(path: string) {
  const snapshot = JSON.parse(readFileSync(path, 'utf8')) as Snapshot;
  const index = await indexState();
  assert.ok(index?.indisvalid && index.indisready);
  assert.match(index.definition, /\("groupId", "subjectId", "teacherId"\)/);
  const digest = await assignmentsDigest();
  assert.deepEqual(digest, snapshot.digest);
  await prisma.$executeRaw`ANALYZE "TeacherAssignment"`;
  const rows = await measure(snapshot.school, 'migrated schema');
  assert.deepEqual(rows, snapshot.rows);
  console.log(
    JSON.stringify({
      index,
      allAssignmentsPreserved: digest.total,
      topRowsPreserved: rows.length,
    }),
  );
}

async function main() {
  const [mode, path] = process.argv.slice(2);
  if ((mode !== 'before' && mode !== 'after') || !path)
    throw new Error('Usage: before|after <snapshot-file>');
  const target = assertIntegrationDatabase();
  await verifyDisposableConnections(target, [
    process.env.DATABASE_URL!,
    process.env.DATABASE_DIRECT_URL!,
    process.env.DATABASE_URL_TEST!,
  ]);
  await (mode === 'before' ? before(path) : after(path));
}

void main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
