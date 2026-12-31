/** Replay using a fresh local disposable DB with all 55 pre-c41 migrations:
 * before <snapshot>, guarded migration deploy of c41, after <snapshot>.
 * Only synthetic rows; snapshot contains a digest, no secret or underlying row.
 */
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import * as bcrypt from 'bcryptjs';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';
import { assertIntegrationDatabase } from '../integration/assert-integration-database';
import { verifyDisposableConnections } from '../helpers/verify-disposable-connection';
import { assertPrismaDisposableConnection } from '../helpers/assert-prisma-disposable-connection';

async function main() {
  const [, , mode, filename] = process.argv;
  assert.ok(filename && ['before', 'after'].includes(mode));
  const target = assertIntegrationDatabase();
  await verifyDisposableConnections(target, [
    process.env.DATABASE_URL!,
    process.env.DATABASE_DIRECT_URL!,
    process.env.DATABASE_URL_TEST!,
  ]);
  await prisma.$transaction(async (tx) => {
    await assertPrismaDisposableConnection(tx, target);
    const [column] = await tx.$queryRaw<
      { is_nullable: string; column_default: string }[]
    >`
      SELECT is_nullable, column_default FROM information_schema.columns
      WHERE table_schema='public' AND table_name='User' AND column_name='passwordExact'
    `;
    if (mode === 'before') {
      assert.equal(column, undefined);
      assert.equal(
        await tx.institution.count({ where: { slug: 'c41-replay' } }),
        0,
        'Use a fresh disposable DB; synthetic replay school must not exist',
      );
      const [migrations] = await tx.$queryRaw<{ count: number }[]>`
        SELECT count(*)::int AS count FROM "_prisma_migrations" WHERE finished_at IS NOT NULL
      `;
      assert.equal(migrations.count, 55);
      const hash = await bcrypt.hash('Sintética-PreMigración-2027!', 4);
      const school = await tx.institution.create({
        data: { nombre: 'Colegio Replay C41', slug: 'c41-replay' },
      });
      // Raw SQL intentionally omits the column, unavailable on the old schema.
      const [staff] = await tx.$queryRaw<{ id: number }[]>`
        INSERT INTO "User" ("publicId", "institutionId", nombres, apellidos, email, codigo, password, role, "authVersion", "updatedAt")
        VALUES (${randomUUID()}, ${school.id}, 'Cuenta', 'Anterior', 'c41-replay-active@test.edu', ${randomUUID()}, ${hash}, 'SECRETARIA', 7, CURRENT_TIMESTAMP)
        RETURNING id
      `;
      await tx.$executeRaw`
        INSERT INTO "User" ("publicId", "institutionId", nombres, apellidos, email, codigo, password, role, "mustChangePassword", "updatedAt", "deletedAt")
        VALUES (${randomUUID()}, ${school.id}, 'Cuenta', 'Archivada', 'c41-replay-archive@test.edu', ${randomUUID()}, ${hash}, 'ESTUDIANTE', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      `;
      await tx.authSession.create({
        data: {
          userId: staff.id,
          jti: randomUUID(),
          tokenHash: 'synthetic-session-hash',
          familyId: randomUUID(),
          expiresAt: new Date(Date.now() + 120_000),
        },
      });
      await tx.passwordResetToken.create({
        data: {
          userId: staff.id,
          token: 'synthetic-reset-hash',
          expiresAt: new Date(Date.now() + 120_000),
        },
      });
    } else {
      assert.equal(column?.is_nullable, 'NO');
      assert.equal(column?.column_default, 'false');
      const [incorrect] = await tx.$queryRaw<
        { count: number }[]
      >`SELECT count(*)::int AS count FROM "User" WHERE "passwordExact"`;
      assert.equal(incorrect.count, 0, 'Every existing hash remains legacy');
    }
    const users = await tx.$queryRaw<{ row: object }[]>`
      SELECT to_jsonb(u) - 'passwordExact' AS row FROM "User" u
      WHERE email LIKE 'c41-replay-%@test.edu' ORDER BY id
    `;
    const sessions = await tx.authSession.findMany({
      where: { user: { email: 'c41-replay-active@test.edu' } },
      orderBy: { id: 'asc' },
    });
    const tokens = await tx.passwordResetToken.findMany({
      where: { user: { email: 'c41-replay-active@test.edu' } },
      orderBy: { id: 'asc' },
    });
    assert.equal(users.length, 2);
    assert.equal(sessions.length, 1);
    assert.equal(tokens.length, 1);
    const allUsers = await tx.$queryRaw<
      { row: object }[]
    >`SELECT to_jsonb(u) - 'passwordExact' AS row FROM "User" u ORDER BY id`;
    const snapshot = {
      count: 4,
      totalUsers: allUsers.length,
      digest: createHash('sha256')
        .update(JSON.stringify({ users, sessions, tokens, allUsers }))
        .digest('hex'),
    };
    if (mode === 'before') {
      writeFileSync(filename, JSON.stringify(snapshot), { mode: 0o600 });
      console.log(
        'Before: four synthetic user/session/reset rows, no passwordExact column.',
      );
    } else {
      assert.deepEqual(
        snapshot,
        JSON.parse(readFileSync(filename, 'utf8')),
        'Existing rows changed',
      );
      console.log(
        'After: four rows identical; passwordExact false for all historical hashes.',
      );
    }
  });
}
main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
