import { cleanTestDb } from '../helpers/db-cleanup';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';

describe('P0 guardia real de limpieza PostgreSQL', () => {
  it('preserva datos sintéticos si una URL nueva no corresponde al cliente ya conectado', async () => {
    const sentinel = await prisma.institution.create({
      data: { nombre: 'QA sentinel', slug: 'qa-guard-sentinel' },
    });
    const keys = [
      'DATABASE_URL',
      'DATABASE_DIRECT_URL',
      'DATABASE_URL_TEST',
    ] as const;
    const previous = keys.map((key) => process.env[key]!);
    try {
      // All three now agree on a different disposable target. The actual
      // existing client still has the original PostgreSQL connection.
      // No connection is attempted to this fictional destination.
      for (const mismatch of ['port', 'database'] as const) {
        keys.forEach((key, i) => {
          const url = new URL(previous[i]);
          if (mismatch === 'port') {
            url.port = url.port === '65431' ? '65430' : '65431';
          } else {
            url.pathname = url.pathname.startsWith('/recedu_e2e')
              ? '/recedu_e2e_other'
              : '/recedu_test_other';
            if (url.pathname === new URL(previous[i]).pathname)
              url.pathname = url.pathname.replace('_other', '_different');
          }
          process.env[key] = url.toString();
        });
        await expect(cleanTestDb(prisma)).rejects.toThrow(
          /conexión PostgreSQL real/,
        );
        expect(
          await prisma.institution.findUnique({ where: { id: sentinel.id } }),
        ).toMatchObject({ slug: 'qa-guard-sentinel' });
      }
    } finally {
      keys.forEach((key, i) => {
        process.env[key] = previous[i];
      });
    }
  });
});
