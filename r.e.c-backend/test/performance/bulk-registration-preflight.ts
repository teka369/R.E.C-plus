/** Local benchmark: exact tenant-scoped email set versus the prior first
 * page of the school roster and an exhaustive paginated roster. Not a
 * production or equal-result latency claim. Guarded synthetic DB only. */
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { PrismaService } from '../../src/prisma/prisma.service';
import { AuditContextService } from '../../src/common/audit-context.service';
import { UsersService } from '../../src/users/users.service';
import { UserRole } from '../../src/users/dto/user-role.enum';
import type { Actor } from '../../src/common/tenant';
import { assertIntegrationDatabase } from '../integration/assert-integration-database';
import { verifyDisposableConnections } from '../helpers/verify-disposable-connection';

const SCHOOLS = 20;
const STUDENTS = 500;
const email = (school: number, n: number) =>
  `rec36.${school}.user.${n}@test.edu`;
async function main() {
  const target = assertIntegrationDatabase();
  await verifyDisposableConnections(target, [
    process.env.DATABASE_URL!,
    process.env.DATABASE_DIRECT_URL!,
    process.env.DATABASE_URL_TEST!,
  ]);
  const prisma = new PrismaService(new AuditContextService());
  await prisma.onModuleInit();
  try {
    assert.equal(
      await prisma.institution.count({
        where: { slug: { startsWith: 'rec36-preflight-' } },
      }),
      0,
      'Use a fresh synthetic database',
    );
    let actor: Actor | undefined;
    for (let n = 0; n < SCHOOLS; n++) {
      const school = await prisma.institution.create({
        data: {
          nombre: `REC import ${n}`,
          slug: `rec36-preflight-${n}`,
          maxUsers: STUDENTS + 10,
        },
      });
      const secretaria = await prisma.user.create({
        data: {
          institutionId: school.id,
          role: 'SECRETARIA',
          email: `rec36.secretary.${n}@test.edu`,
          nombres: 'Secretaría',
          apellidos: 'Sintética',
          password: 'not-a-login',
        },
      });
      await prisma.user.createMany({
        data: Array.from({ length: STUDENTS }, (_, i) => ({
          institutionId: school.id,
          role: 'ESTUDIANTE' as const,
          email: email(n, i),
          nombres: 'Alumno sintético',
          apellidos: String(i),
          password: 'not-a-login',
        })),
      });
      if (n === 0)
        actor = {
          userId: secretaria.id,
          role: UserRole.SECRETARIA,
          institutionId: school.id,
        };
    }
    assert.ok(actor);
    const schoolActor = actor;
    await prisma.user.create({
      data: {
        institutionId: schoolActor.institutionId,
        role: 'ESTUDIANTE',
        email: 'rec36.archived@test.edu',
        nombres: 'Archivado',
        apellidos: 'Sintético',
        password: 'not-a-login',
        deletedAt: new Date(),
      },
    });
    const service = new UsersService(prisma);
    // 20 in this school (15 old, 5 newest), one archived school account,
    // 10 foreign and 169 absent. The response must never disclose the 10 foreign.
    const requested = [
      ...Array.from({ length: 15 }, (_, i) => email(0, i)),
      ...Array.from({ length: 5 }, (_, i) => email(0, STUDENTS - i - 1)),
      'rec36.archived@test.edu',
      ...Array.from({ length: 10 }, (_, i) => email(1, i)),
      ...Array.from({ length: 169 }, (_, i) => `rec36.missing.${i}@test.edu`),
    ];
    assert.equal(requested.length, 200);
    const lookup = new Set(requested);
    const old = async (all: boolean) => {
      const begin = performance.now();
      const responses = [
        await service.findAll(schoolActor, undefined, undefined, {
          page: 1,
          limit: all ? 100 : 20,
        }),
      ];
      if (all) {
        for (let page = 2; page <= responses[0].meta.totalPages; page++) {
          responses.push(
            await service.findAll(schoolActor, undefined, undefined, {
              page,
              limit: 100,
            }),
          );
        }
      }
      let matches = 0;
      for (const response of responses) {
        for (const row of response.data) {
          if (lookup.has((row as { email: string }).email)) matches++;
        }
      }
      return {
        ms: performance.now() - begin,
        matches,
        calls: responses.length,
        bytes: responses.reduce(
          (total, response) =>
            total + Buffer.byteLength(JSON.stringify(response)),
          0,
        ),
      };
    };
    const exact = async () => {
      const begin = performance.now();
      const response = await service.bulkPreflight(schoolActor, requested);
      const actual = new Set(response.existingEmails);
      assert.equal(actual.size, 21);
      assert.ok(
        [...actual].every(
          (value) =>
            value === 'rec36.archived@test.edu' ||
            value.startsWith('rec36.0.user.'),
        ),
      );
      return {
        ms: performance.now() - begin,
        matches: actual.size,
        calls: 1,
        bytes: Buffer.byteLength(JSON.stringify(response)),
      };
    };
    await old(false);
    await old(true);
    await exact();
    type Sample = Awaited<ReturnType<typeof exact>>;
    const samples: Record<string, Sample[]> = {
      oldFirstPage: [],
      fullRoster: [],
      exact: [],
    };
    const cases = [
      ['oldFirstPage', () => old(false)],
      ['fullRoster', () => old(true)],
      ['exact', exact],
    ] as const;
    for (let i = 0; i < 7; i++) {
      for (const [name, fn] of [
        ...cases.slice(i % 3),
        ...cases.slice(0, i % 3),
      ]) {
        samples[name].push(await fn());
      }
    }
    assert.ok(
      samples.oldFirstPage.every((s) => s.matches === 5 && s.calls === 1),
    );
    assert.ok(
      samples.fullRoster.every((s) => s.matches === 20 && s.calls === 6),
    );
    const median = (values: number[]) =>
      [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
    console.log(
      JSON.stringify(
        {
          schools: SCHOOLS,
          studentsPerSchool: STUDENTS,
          emails: requested.length,
          exactRequestBytes: Buffer.byteLength(
            JSON.stringify({ emails: requested }),
          ),
          results: Object.fromEntries(
            Object.entries(samples).map(([name, list]) => [
              name,
              {
                msMedian: median(list.map((s) => s.ms)),
                responseBytesMedian: median(list.map((s) => s.bytes)),
                calls: list[0].calls,
                matches: list[0].matches,
              },
            ]),
          ),
        },
        null,
        2,
      ),
    );
  } finally {
    await prisma.onModuleDestroy();
  }
}
void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
