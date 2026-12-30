import { Client } from 'pg';
import { assertE2eDatabase } from '../e2e/assert-e2e-database';
import { assertIntegrationDatabase } from '../integration/assert-integration-database';
import {
  assertConnectedDatabaseTarget,
  DESTINATION_ENV_OVERRIDES,
  type ConnectedDatabase,
} from '../helpers/disposable-database';
import { cleanTestDb } from '../helpers/db-cleanup';
import { verifyDisposableConnections } from '../helpers/verify-disposable-connection';
import { assertDisposableRedisUrl } from '../helpers/disposable-redis';

jest.mock('pg', () => ({ Client: jest.fn() }));

const local = 'postgresql://qa@127.0.0.1:55432/recedu_test';
const e2e = 'postgresql://qa@127.0.0.1:55432/recedu_e2e';
const env = {
  E2E_DATABASE: '1',
  DATABASE_URL: local,
  DATABASE_DIRECT_URL: local,
  DATABASE_URL_TEST: local,
};
const actual: ConnectedDatabase = {
  host: '127.0.0.1',
  port: 55432,
  database: 'recedu_test',
  schema: 'public',
};

describe('guardia compartida de bases desechables', () => {
  const saved = process.env;
  beforeEach(() => {
    jest.resetAllMocks();
    process.env = { ...saved, ...env };
    for (const key of DESTINATION_ENV_OVERRIDES) delete process.env[key];
    delete process.env.REDIS_URL;
    delete process.env.REDIS_TEST;
    delete process.env.SOCKET_REDIS_TEST;
  });
  afterEach(() => {
    process.env = saved;
  });

  it.each([
    '?host=invalid.example',
    '?h%6fst=invalid.example',
    '?port=5432',
    '?database=real',
    '?dbname=real',
    '?options=-c%20search_path%3Dprivate',
    '?schema=other',
    '?schema=public&schema=public',
    '/extra',
    '%2Fextra',
    '#fragment',
    '?user=other',
  ])('rechaza destino ambiguo de E2E e integración (%s)', (suffix) => {
    expect(() => assertE2eDatabase(e2e + suffix, e2e)).toThrow();
    expect(() =>
      assertIntegrationDatabase({ ...env, DATABASE_URL: local + suffix }),
    ).toThrow();
  });

  it.each([
    'DATABASE_URL',
    'DATABASE_DIRECT_URL',
    'DATABASE_URL_TEST',
  ] as const)('exige %s explícita y rechaza una base remota', (key) => {
    expect(() =>
      assertIntegrationDatabase({ ...env, [key]: undefined }),
    ).toThrow(key);
    expect(() =>
      assertIntegrationDatabase({
        ...env,
        [key]: 'postgresql://qa@invalid.example/recedu_test',
      }),
    ).toThrow(/loopback/);
  });

  it('rechaza flags ausentes, discrepancias de puerto, host y nombre', () => {
    expect(() =>
      assertIntegrationDatabase({ ...env, E2E_DATABASE: undefined }),
    ).toThrow(/E2E_DATABASE=1/);
    expect(() =>
      assertIntegrationDatabase({
        ...env,
        DATABASE_URL_TEST: local.replace('55432', '55433'),
      }),
    ).toThrow(/mismo host/);
    expect(() =>
      assertIntegrationDatabase({
        ...env,
        DATABASE_DIRECT_URL: local.replace('127.0.0.1', 'localhost'),
      }),
    ).toThrow(/mismo host/);
    expect(() =>
      assertIntegrationDatabase({
        ...env,
        DATABASE_URL_TEST: local + '_other',
      }),
    ).toThrow(/mismo host/);
  });

  it.each(DESTINATION_ENV_OVERRIDES)(
    'rechaza variable de destino implícita %s',
    (key) => {
      expect(() => assertIntegrationDatabase({ ...env, [key]: 'set' })).toThrow(
        key,
      );
    },
  );

  it.each([
    'redis://invalid.example:6379',
    'redis://127.0.0.1:6379?path=/tmp/other.sock',
    'redis://127.0.0.1:6379?port=6380',
    'rediss://127.0.0.1:6379',
    'redis://127.0.0.1:6379#fragment',
  ])('rechaza URL Redis de pruebas ambigua: %s', (value) => {
    expect(() => assertDisposableRedisUrl(value)).toThrow();
    expect(() =>
      assertIntegrationDatabase({ ...env, REDIS_URL: value }),
    ).toThrow(/REDIS_URL/);
  });
  it('acepta Redis loopback explícito y exige URL para pruebas Redis habilitadas', () => {
    expect(assertDisposableRedisUrl('redis://[::1]:6379/0')).toBe(
      'redis://[::1]:6379/0',
    );
    expect(() =>
      assertIntegrationDatabase({ ...env, SOCKET_REDIS_TEST: '1' }),
    ).toThrow(/REDIS_URL/);
  });

  it('mantiene compatibilidad de schema=public, puerto implícito y IPv6 loopback', () => {
    expect(
      assertIntegrationDatabase({
        ...env,
        DATABASE_URL_TEST: local + '?schema=public',
      }),
    ).toEqual(actual);
    const ipv6 = 'postgresql://qa@[::1]/recedu_test_x';
    expect(
      assertIntegrationDatabase({
        ...env,
        DATABASE_URL: ipv6,
        DATABASE_DIRECT_URL: ipv6,
        DATABASE_URL_TEST: ipv6,
      }),
    ).toEqual({
      host: '::1',
      port: 5432,
      database: 'recedu_test_x',
      schema: 'public',
    });
    expect(() => assertE2eDatabase(local, local)).toThrow(/recedu_e2e/);
  });

  it.each([
    { host: '10.0.0.2' },
    { host: null },
    { port: 5432 },
    { database: 'recedu_test_other' },
    { schema: 'private' },
  ])('comprueba identidad física antes de autorizar: %j', (change) => {
    expect(() =>
      assertConnectedDatabaseTarget(assertIntegrationDatabase(), {
        ...actual,
        ...change,
      }),
    ).toThrow(/conexión PostgreSQL real/);
  });

  it('rechaza toda la lista antes de abrir una conexión si cualquier URL es inválida', async () => {
    await expect(
      verifyDisposableConnections(assertIntegrationDatabase(), [
        local,
        local + '?host=invalid.example',
      ]),
    ).rejects.toThrow();
    expect(Client).not.toHaveBeenCalled();
  });

  it('verifica solo una vez URLs idénticas y cierra la conexión', async () => {
    const fake = {
      connect: jest.fn().mockResolvedValue(undefined),
      query: jest.fn().mockResolvedValue({ rows: [actual] }),
      end: jest.fn().mockResolvedValue(undefined),
    };
    jest.mocked(Client).mockImplementation(() => fake as unknown as Client);
    await verifyDisposableConnections(assertIntegrationDatabase(), [
      local,
      local,
      local,
    ]);
    expect(Client).toHaveBeenCalledTimes(1);
    expect(fake.query).toHaveBeenCalledTimes(1);
    expect(fake.end).toHaveBeenCalledTimes(1);
  });

  it('no inicia transacción de limpieza si la configuración es inválida', async () => {
    const prisma = { $transaction: jest.fn() };
    process.env.DATABASE_URL_TEST = local + '_other';
    await expect(cleanTestDb(prisma as never)).rejects.toThrow(/mismo host/);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('no ejecuta TRUNCATE cuando el cliente ya construido apunta a otra base', async () => {
    const tx = {
      $queryRaw: jest
        .fn()
        .mockResolvedValue([{ ...actual, database: 'other' }]),
      $executeRaw: jest.fn(),
    };
    const prisma = {
      $transaction: jest.fn((fn: (client: typeof tx) => Promise<void>) =>
        fn(tx),
      ),
    };
    await expect(cleanTestDb(prisma as never)).rejects.toThrow(
      /conexión PostgreSQL real/,
    );
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.$executeRaw).not.toHaveBeenCalled();
  });

  it('verifica dentro de la misma transacción antes de truncar', async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([actual]),
      $executeRaw: jest.fn().mockResolvedValue(0),
    };
    const prisma = {
      $transaction: jest.fn((fn: (client: typeof tx) => Promise<void>) =>
        fn(tx),
      ),
    };
    await cleanTestDb(prisma as never);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.$executeRaw.mock.invocationCallOrder[0],
    );
  });
});
