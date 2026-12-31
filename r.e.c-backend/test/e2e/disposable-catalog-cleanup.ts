// Test-only cleanup. Production deletion must go through the protected API.
// Every use revalidates the disposable DB identity on the transaction itself.
import { PrismaClient, type Prisma } from '@prisma/client';
import { createPgAdapter } from '../../src/prisma/pg-adapter';
import { assertE2eDatabase } from './assert-e2e-database';
import { assertPrismaDisposableConnection } from '../helpers/assert-prisma-disposable-connection';
import { verifyDisposableConnections } from '../helpers/verify-disposable-connection';

export async function removeSyntheticGroupRows(
  tx: Prisma.TransactionClient,
  institutionId: number,
  groupIds: number[],
) {
  await assertPrismaDisposableConnection(tx, assertE2eDatabase());
  if (!groupIds.length) return;
  const where = { groupId: { in: groupIds }, group: { institutionId } };
  // Explicit ordered teardown of disposable fixture rows. Never disable FKs.
  await tx.studentAcademicRecord.deleteMany({ where });
  await tx.studentGroup.deleteMany({ where });
  await tx.gradePerformance.deleteMany({ where });
  await tx.teacherAssignment.deleteMany({ where });
  await tx.studyMaterial.deleteMany({ where });
  await tx.syllabus.deleteMany({ where });
  await tx.feedback.deleteMany({ where });
  await tx.weeklyScheduleEntry.deleteMany({ where });
  await tx.scheduleNote.deleteMany({ where });
  await tx.scheduleEvent.deleteMany({ where });
  await tx.recoveryRequest.deleteMany({ where });
  await tx.groupInfo.deleteMany({ where });
  await tx.academicOffering.deleteMany({ where });
  await tx.groupSubject.deleteMany({ where });
  await tx.group.deleteMany({ where: { institutionId, id: { in: groupIds } } });
}

/** Existing seed reset, explicitly ordered after RESTRICT FKs. Allow only the
 * three synthetic institutions owned by seed-e2e, never arbitrary slugs. */
export async function resetSyntheticInstitution(
  prisma: PrismaClient,
  slug: string,
) {
  if (
    !['e2e-recedu', 'e2e-recedu-catalog', 'e2e-recedu-rollover'].includes(slug)
  )
    throw new Error('Institución fuera del fixture E2E');
  await prisma.$transaction(
    async (tx) => {
      await assertPrismaDisposableConnection(tx, assertE2eDatabase());
      const existing = await tx.institution.findUnique({
        where: { slug },
        select: { id: true, groups: { select: { id: true } } },
      });
      if (!existing) return;
      await removeSyntheticGroupRows(
        tx,
        existing.id,
        existing.groups.map((g) => g.id),
      );
      await tx.user.deleteMany({ where: { institutionId: existing.id } });
      await tx.grade.deleteMany({ where: { institutionId: existing.id } });
      await tx.subject.deleteMany({ where: { institutionId: existing.id } });
      await tx.academicPeriod.deleteMany({
        where: { institutionId: existing.id },
      });
      await tx.institutionGradingPolicy.deleteMany({
        where: { institutionId: existing.id },
      });
      await tx.institution.delete({ where: { id: existing.id, slug } });
    },
    { timeout: 30000 },
  );
}

// Only named synthetic groups created by these browser tests may be removed.
// The seed/original teaching group cannot match this allowlist.
const temporaryGroupNames = [
  'Ciclo33 grupo alterno',
  'Cambio 25',
  'Origen 26',
  'Destino 26',
  'C36 Director sin clase',
  'C36 Segundo temario',
  'Grupo panel ciclo 35',
] as const;

async function main() {
  const [, , idText, name] = process.argv;
  const id = Number(idText);
  if (
    !Number.isSafeInteger(id) ||
    id <= 0 ||
    !temporaryGroupNames.some((n) => n === name)
  )
    throw new Error('Grupo fuera del fixture temporal E2E');
  const target = assertE2eDatabase();
  await verifyDisposableConnections(target, [
    process.env.DATABASE_URL!,
    process.env.DATABASE_DIRECT_URL!,
  ]);
  const prisma = new PrismaClient({
    adapter: createPgAdapter(process.env.DATABASE_URL!),
  });
  try {
    await prisma.$transaction(async (tx) => {
      await assertPrismaDisposableConnection(tx, target);
      const group = await tx.group.findFirst({
        where: { id, nombre: name, institution: { slug: 'e2e-recedu' } },
        select: { id: true, institutionId: true },
      });
      if (!group)
        throw new Error(
          'El grupo temporal no coincide con la institución y nombre esperados',
        );
      await removeSyntheticGroupRows(tx, group.institutionId, [group.id]);
    });
  } finally {
    await prisma.$disconnect();
  }
}
if (require.main === module)
  void main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
