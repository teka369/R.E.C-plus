import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

describe('Local-only legacy account CLI preflight', () => {
  const script = resolve(__dirname, '../../../scripts/seed-from-json.js');
  const local = 'postgresql://fixture@127.0.0.1:1/recedu_test';
  const valid = {
    nombres: 'Docente',
    apellidos: 'Sintético',
    email: 'fixture@test.edu',
    password: 'SyntheticPass1!',
    role: 'PROFESOR',
  };
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'rec-seed-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  function run(
    items: unknown = [valid],
    override: NodeJS.ProcessEnv = {},
    includeFile = true,
  ) {
    const file = join(dir, 'fixtures.json');
    writeFileSync(file, JSON.stringify(items), { mode: 0o600 });
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_ENV: 'test',
      E2E_DATABASE: '1',
      DATABASE_URL: local,
      INSTITUTION_ID: '1',
    };
    for (const key of [
      'PGHOST',
      'PGPORT',
      'PGDATABASE',
      'PGHOSTADDR',
      'PGSERVICE',
      'PGSERVICEFILE',
      'PGSYSCONFDIR',
      'PGOPTIONS',
      'REC_TEST_POSTGRES_CONTAINER_ID',
    ])
      delete env[key];
    const result = spawnSync(
      process.execPath,
      [script, ...(includeFile ? [file] : [])],
      {
        env: { ...env, ...override },
        encoding: 'utf8',
        timeout: 10000,
      },
    );
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).not.toContain(valid.password);
    expect(result.stdout + result.stderr).not.toContain(valid.email);
    return result.stderr;
  }

  it.each([
    { DATABASE_URL: 'postgresql://fixture@invalid.example/recedu_test' },
    { DATABASE_URL: local + '?host=invalid.example' },
    { DATABASE_URL: local + '?schema=public&schema=public' },
    { DATABASE_URL: local.replace('recedu_test', 'rec_db') },
    { PGHOST: 'invalid.example' },
    { NODE_ENV: 'production' },
    { E2E_DATABASE: '' },
  ])(
    'rejects unsafe database destinations before reading fixtures: %j',
    (override) => {
      expect(run([valid], override)).toContain('bases locales');
    },
  );

  it('rejects a spoofed CI service identity outside the verified CI runner', () => {
    expect(
      run([valid], {
        REC_TEST_POSTGRES_CONTAINER_ID: 'a'.repeat(64),
        GITHUB_ACTIONS: 'false',
        CI: 'false',
      }),
    ).toContain('verificar el servicio PostgreSQL');
  });

  it.each(['', '0', '-1', '1.5', '1e2'])(
    'requires a positive explicit school ID (%s)',
    (id) => {
      expect(run([valid], { INSTITUTION_ID: id })).toContain('INSTITUTION_ID');
    },
  );

  it('does not read a default fixture file', () => {
    expect(run([valid], {}, false)).toContain('archivo JSON');
  });

  it.each([
    { ...valid, role: 'SUPER_ADMIN' },
    { ...valid, role: 'UNKNOWN' },
    { ...valid, role: null },
  ])('rejects non-institutional roles before opening a database', (item) => {
    expect(run([item])).toContain('rol institucional inválido');
  });

  it('rejects an injected school ID and duplicate normalized emails', () => {
    expect(run([{ ...valid, institutionId: 2 }])).toContain(
      'campos no admitidos',
    );
    expect(run([valid, { ...valid, email: ' FIXTURE@TEST.EDU ' }])).toContain(
      'duplicado',
    );
  });

  it('rejects missing or invalid credentials without revealing them', () => {
    expect(run([{ ...valid, password: '' }])).toContain('contraseña inválida');
    expect(run([{ ...valid, email: 'not-an-email' }])).toContain(
      'correo inválido',
    );
  });
});
