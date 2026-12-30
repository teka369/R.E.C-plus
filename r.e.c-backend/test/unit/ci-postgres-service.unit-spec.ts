import { execFileSync } from 'node:child_process';
import {
  inspectCiPostgresNetwork,
  withCiPostgresService,
} from '../helpers/ci-postgres-service';
import { assertConnectedDatabaseTarget } from '../helpers/disposable-database';

jest.mock('node:child_process', () => ({ execFileSync: jest.fn() }));
const inspect = {
  image: 'postgres:15',
  running: true,
  networks: {
    github_network_abcd: { IPAddress: '172.18.0.2', Aliases: ['postgres'] },
  },
  bindings: [{ HostPort: '5432' }],
};
const target = {
  host: 'localhost',
  port: 5432,
  database: 'recedu_test',
  schema: 'public' as const,
};
const identity = {
  host: '172.18.0.2',
  port: 5432,
  database: 'recedu_test',
  schema: 'public',
};
const ci = {
  GITHUB_ACTIONS: 'true',
  CI: 'true',
  E2E_DATABASE: '1',
  REC_TEST_POSTGRES_CONTAINER_ID: 'a'.repeat(64),
};

describe('PostgreSQL del job de GitHub Actions', () => {
  it('mantiene bloqueo de direcciones bridge fuera de CI', () => {
    expect(() =>
      assertConnectedDatabaseTarget(
        withCiPostgresService(target, {}),
        identity,
      ),
    ).toThrow(/conexión PostgreSQL real/);
    expect(() =>
      withCiPostgresService(target, { ...ci, GITHUB_ACTIONS: undefined }),
    ).toThrow(/solo se permite/);
    expect(execFileSync).not.toHaveBeenCalled();
  });
  it('verifica el contenedor exacto con el Docker local y conserva la comprobación de base/puerto', () => {
    jest.mocked(execFileSync).mockReturnValue(JSON.stringify(inspect));
    const verified = withCiPostgresService(target, ci);
    expect(execFileSync).toHaveBeenCalledWith(
      'docker',
      expect.arrayContaining([
        'unix:///var/run/docker.sock',
        ci.REC_TEST_POSTGRES_CONTAINER_ID,
      ]),
      expect.anything(),
    );
    expect(verified.ciServerAddress).toBe('172.18.0.2');
    expect(() =>
      assertConnectedDatabaseTarget(verified, identity),
    ).not.toThrow();
    for (const change of [
      { host: '172.18.0.3' },
      { port: 5433 },
      { database: 'recedu_test_other' },
      { schema: 'private' },
    ]) {
      expect(() =>
        assertConnectedDatabaseTarget(verified, { ...identity, ...change }),
      ).toThrow(/conexión PostgreSQL real/);
    }
    expect(() => withCiPostgresService({ ...target, port: 5433 }, ci)).toThrow(
      /puerto publicado/,
    );
  });
  it.each([
    { image: 'other' },
    { running: false },
    { bindings: [{ HostPort: '5433' }] },
    { networks: { other: { IPAddress: '172.18.0.2', Aliases: ['postgres'] } } },
    {
      networks: {
        github_network_abcd: { IPAddress: '8.8.8.8', Aliases: ['postgres'] },
      },
    },
    {
      networks: {
        github_network_abcd: { IPAddress: '172.18.0.2', Aliases: ['other'] },
      },
    },
  ])('rechaza metadata Docker inesperada %j', (change) => {
    expect(() =>
      inspectCiPostgresNetwork(JSON.stringify({ ...inspect, ...change })),
    ).toThrow();
  });
});
