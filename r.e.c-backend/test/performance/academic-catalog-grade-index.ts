/**
 * Compare the lookup a grade deletion needs with/without the grade-leading
 * index. Run before on a NEW disposable integration DB through c37 migrations,
 * apply guarded test:integration:migrate, then run after. Not HTTP/production
 * latency or a benchmark of destructive deletion. No real records.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';
import { assertIntegrationDatabase } from '../integration/assert-integration-database';
import { verifyDisposableConnections } from '../helpers/verify-disposable-connection';

type Plan = {
  'Node Type': string;
  'Index Name'?: string;
  'Shared Hit Blocks': number;
  'Shared Read Blocks': number;
  'Rows Removed by Filter'?: number;
  Plans?: Plan[];
};
type Result = { Plan: Plan; 'Execution Time': number };
function nodes(plan: Plan): Plan[] {
  return [plan, ...(plan.Plans ?? []).flatMap(nodes)];
}
async function measure(gradeId: number, label: string) {
  const samples: number[] = [];
  let last!: Result;
  for (let i = 0; i < 8; i++) {
    const rows = await prisma.$queryRaw<{ 'QUERY PLAN': Result[] }[]>`
      EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
      SELECT 1 FROM "Group" WHERE "gradeId"=${gradeId} LIMIT 1`;
    last = rows[0]['QUERY PLAN'][0];
    if (i > 0) samples.push(last['Execution Time']);
  }
  console.log(
    JSON.stringify({
      label,
      samplesMs: samples,
      medianMs: [...samples].sort((a, b) => a - b)[3],
      nodes: nodes(last.Plan).map((p) => ({
        node: p['Node Type'],
        index: p['Index Name'],
        removed: p['Rows Removed by Filter'],
      })),
      sharedHits: last.Plan['Shared Hit Blocks'],
      sharedReads: last.Plan['Shared Read Blocks'],
    }),
  );
}
async function main() {
  const [, , mode, path] = process.argv;
  assert.ok(path && ['before', 'after'].includes(mode));
  const target = assertIntegrationDatabase();
  await verifyDisposableConnections(target, [
    process.env.DATABASE_URL!,
    process.env.DATABASE_DIRECT_URL!,
    process.env.DATABASE_URL_TEST!,
  ]);
  await prisma.$connect();
  const [index] = await prisma.$queryRaw<
    { exists: boolean }[]
  >`SELECT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname='public' AND indexname='Group_gradeId_idx') AS exists`;
  assert.equal(index.exists, mode === 'after');
  let gradeId: number;
  if (mode === 'before') {
    assert.equal(
      await prisma.institution.count(),
      0,
      'Requires a fresh disposable database',
    );
    const schools = await prisma.institution.createManyAndReturn({
      data: Array.from({ length: 100 }, (_, i) => ({
        nombre: 'Escuela sintética ' + i,
        slug: 'catalog-index-school-' + i,
      })),
    });
    const grades = await prisma.grade.createManyAndReturn({
      data: schools.flatMap((school) =>
        Array.from({ length: 5 }, (_, i) => ({
          institutionId: school.id,
          nombre: 'Grado ' + i,
        })),
      ),
    });
    for (let i = 0; i < grades.length; i += 100) {
      await prisma.group.createMany({
        data: grades.slice(i, i + 100).flatMap((grade) =>
          Array.from({ length: 40 }, (_, j) => ({
            institutionId: grade.institutionId,
            gradeId: grade.id,
            nombre: 'Grupo ' + j,
          })),
        ),
      });
    }
    gradeId = (
      await prisma.grade.create({
        data: {
          institutionId: schools[0].id,
          nombre: 'Nuevo grado sin grupos',
        },
      })
    ).id;
    writeFileSync(path, JSON.stringify({ gradeId }));
  } else {
    const data = JSON.parse(readFileSync(path, 'utf8')) as { gradeId: number };
    gradeId = data.gradeId;
  }
  assert.equal(await prisma.group.count(), 20000);
  assert.equal(await prisma.group.count({ where: { gradeId } }), 0);
  await prisma.$executeRaw`ANALYZE "Group"`;
  await measure(gradeId, mode);
}
void main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
