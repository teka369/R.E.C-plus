/**
 * Guarded replay using only a new local integration database. Before: apply
 * migrations through teacher_assignment_pair_index. After: apply the sequence
 * repair using Prisma deploy. Do not run against existing data.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';
import { assertIntegrationDatabase } from '../integration/assert-integration-database';
import { verifyDisposableConnections } from '../helpers/verify-disposable-connection';

const serialize = (value: unknown) => JSON.stringify(value);
async function snapshot() {
  return {
    configs: await prisma.recoveryConfig.findMany({ orderBy: { id: 'asc' } }),
    schedules: await prisma.recoverySchedule.findMany({
      orderBy: { id: 'asc' },
    }),
  };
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
  if (mode === 'before') {
    assert.equal(
      await prisma.recoveryConfig.count(),
      0,
      'Use a fresh disposable database',
    );
    assert.equal(
      await prisma.recoverySchedule.count(),
      0,
      'Use a fresh disposable database',
    );
    for (let n = 0; n < 20; n++) {
      const school = await prisma.institution.create({
        data: { nombre: `Synthetic ${n}`, slug: `recovery-seq-${n}` },
      });
      const period = await prisma.academicPeriod.create({
        data: {
          institutionId: school.id,
          nombre: 'Prueba',
          codigo: '2027',
          tipo: 'TERM',
          estado: 'ACTIVE',
          fechaInicio: new Date('2027-01-01'),
          fechaFin: new Date('2027-12-31'),
        },
      });
      await prisma.recoveryConfig.create({
        data: {
          id: 5000 + n,
          academicPeriodId: period.id,
          startAt: new Date('2027-02-01'),
          endAt: new Date('2027-02-05'),
        },
      });
      await prisma.recoverySchedule.create({
        data: {
          id: 8000 + n,
          academicPeriodId: period.id,
          originalName: 'sintético.pdf',
          mimeType: 'application/pdf',
          filePath: `schedules/synthetic-${n}.pdf`,
        },
      });
    }
    // A previously allocated sequence number must also never be reused.
    await prisma.$queryRaw`SELECT setval('recoveryconfig_id_seq', 10000, true)`;
    const before = await snapshot();
    writeFileSync(filename, serialize(before));
    console.log(
      'Before: 20 configs + 20 schedules; manual ids 5000..5019, 8000..8019, config sequence high-water 10000',
    );
  } else {
    assert.equal(
      serialize(await snapshot()),
      readFileSync(filename, 'utf8'),
      'Existing rows changed',
    );
    const school = await prisma.institution.create({
      data: { nombre: 'Synthetic additional', slug: 'recovery-seq-after' },
    });
    const period = await prisma.academicPeriod.create({
      data: {
        institutionId: school.id,
        nombre: 'Prueba',
        codigo: '2027',
        tipo: 'TERM',
        estado: 'ACTIVE',
        fechaInicio: new Date('2027-01-01'),
        fechaFin: new Date('2027-12-31'),
      },
    });
    const config = await prisma.recoveryConfig.create({
      data: {
        academicPeriodId: period.id,
        startAt: new Date('2027-02-01'),
        endAt: new Date('2027-02-05'),
      },
    });
    const schedule = await prisma.recoverySchedule.create({
      data: {
        academicPeriodId: period.id,
        originalName: 'sintético.pdf',
        mimeType: 'application/pdf',
        filePath: 'schedules/synthetic-after.pdf',
      },
    });
    assert.ok(config.id > 10000);
    assert.ok(schedule.id > 8019);
    console.log(
      `After: all 40 legacy rows byte-identical as JSON; new ids ${config.id}, ${schedule.id}`,
    );
  }
}
main()
  .finally(() => prisma.$disconnect())
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
