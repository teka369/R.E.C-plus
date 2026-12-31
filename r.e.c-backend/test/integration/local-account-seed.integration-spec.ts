import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import * as bcrypt from 'bcryptjs';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';

const execute = promisify(execFile);
const scripts = resolve(__dirname, '../../scripts');
const password = 'SyntheticPass1!';
const account = (email: string, role = 'PROFESOR') => ({
  nombres: 'Docente',
  apellidos: 'Sintético',
  email,
  password,
  role,
});

describe('Legacy local account CLI against disposable PostgreSQL', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'rec-local-seed-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  async function school(slug: string, maxUsers = 3) {
    return prisma.institution.create({
      data: { nombre: 'Colegio sintético ' + slug, slug, maxUsers },
    });
  }

  async function run(
    script: string,
    institutionId: number,
    args: string[] = [],
    additionalEnv: NodeJS.ProcessEnv = {},
  ) {
    const env = {
      ...process.env,
      NODE_ENV: 'test',
      E2E_DATABASE: '1',
      INSTITUTION_ID: String(institutionId),
      ...additionalEnv,
    };
    try {
      const { stdout, stderr } = await execute(
        process.execPath,
        [join(scripts, script), ...args],
        { env, encoding: 'utf8', timeout: 15000 },
      );
      expect(stdout + stderr).not.toContain(password);
      return { ok: true, stdout, stderr };
    } catch (error) {
      const result = error as {
        code?: number;
        stdout?: string;
        stderr?: string;
      };
      expect(result.code).toBe(1);
      expect((result.stdout ?? '') + (result.stderr ?? '')).not.toContain(
        password,
      );
      return {
        ok: false,
        stdout: result.stdout ?? '',
        stderr: result.stderr ?? '',
      };
    }
  }

  function seed(institutionId: number, items: unknown) {
    const file = join(dir, randomUUID() + '.json');
    writeFileSync(file, JSON.stringify(items), { mode: 0o600 });
    return run('seed-from-json.js', institutionId, [file]);
  }

  it('uses the explicitly selected school, normalizes email, and is idempotent without password changes', async () => {
    const other = await school('first-school');
    const target = await school('selected-school');
    const rows = [
      account(' TEACHER@TEST.EDU '),
      account('student@test.edu', 'ESTUDIANTE'),
    ];
    const first = await seed(target.id, rows);
    expect(first.ok).toBe(true);
    expect(first.stdout).toContain('2 creados');
    const teacher = await prisma.user.findUniqueOrThrow({
      where: { email: 'teacher@test.edu' },
    });
    expect(teacher).toMatchObject({
      institutionId: target.id,
      role: 'PROFESOR',
      passwordExact: true,
      mustChangePassword: true,
    });
    expect(await bcrypt.compare(password, teacher.password)).toBe(true);
    expect(
      await prisma.user.count({ where: { institutionId: other.id } }),
    ).toBe(0);
    const second = await seed(target.id, rows);
    expect(second.ok).toBe(true);
    expect(second.stdout).toContain('2 existentes sin cambios');
    expect(
      await prisma.user.findUnique({ where: { id: teacher.id } }),
    ).toMatchObject({
      password: teacher.password,
      authVersion: teacher.authVersion,
    });
    expect(
      await prisma.user.count({ where: { institutionId: target.id } }),
    ).toBe(2);
  });

  it('rejects a whole batch when a historical email belongs to another school or an archived account', async () => {
    const foreign = await school('foreign');
    const target = await school('target');
    const original = await prisma.user.create({
      data: {
        ...account('Foreign@TEST.EDU'),
        role: 'PROFESOR',
        password: await bcrypt.hash(password, 10),
        institutionId: foreign.id,
      },
    });
    const archived = await prisma.user.create({
      data: {
        ...account('archived@test.edu'),
        role: 'PROFESOR',
        password: original.password,
        institutionId: target.id,
        deletedAt: new Date(),
      },
    });
    const mismatched = await prisma.user.create({
      data: {
        ...account('wrong-role@test.edu'),
        role: 'ESTUDIANTE',
        password: original.password,
        institutionId: target.id,
      },
    });
    for (const email of [
      'foreign@test.edu',
      archived.email,
      mismatched.email,
    ]) {
      const refused = await seed(target.id, [
        account('new@test.edu'),
        account(email),
      ]);
      expect(refused.ok).toBe(false);
      expect(refused.stderr).toContain('cuenta incompatible o archivada');
      expect(refused.stderr).not.toContain(email);
      expect(
        await prisma.user.findUnique({ where: { email: 'new@test.edu' } }),
      ).toBeNull();
    }
    expect(
      await prisma.user.findUnique({ where: { id: original.id } }),
    ).toMatchObject({
      institutionId: foreign.id,
      role: 'PROFESOR',
      password: original.password,
    });
  });

  it('enforces school activation and capacity atomically, with the same Secretaría seat exemption', async () => {
    const target = await school('capacity', 1);
    const tooMany = await seed(target.id, [
      account('a@test.edu'),
      account('b@test.edu', 'ESTUDIANTE'),
      account('secretary@test.edu', 'SECRETARIA'),
    ]);
    expect(tooMany.ok).toBe(false);
    expect(tooMany.stderr).toContain('cupos');
    expect(await prisma.user.count()).toBe(0);
    const valid = await seed(target.id, [
      account('a@test.edu'),
      account('secretary@test.edu', 'SECRETARIA'),
    ]);
    expect(valid.ok).toBe(true);
    expect(await prisma.user.count()).toBe(2);
    const denied = await run('create-teacher.js', target.id, [], {
      TEACHER_EMAIL: 'b@test.edu',
      TEACHER_PASSWORD: password,
    });
    expect(denied.ok).toBe(false);
    expect(denied.stderr).toContain('cupos');
    const alias = await run('seed-secretaria.js', target.id, [], {
      SECRETARIA_EMAIL: 'alias-secretary@test.edu',
      SECRETARIA_BOOTSTRAP_PASSWORD: password,
    });
    expect(alias.ok).toBe(true);
    expect(
      await prisma.user.findUnique({
        where: { email: 'alias-secretary@test.edu' },
      }),
    ).toMatchObject({
      institutionId: target.id,
      role: 'SECRETARIA',
    });
    const direct = await run('create-secretaria.js', target.id, [], {
      SECRETARIA_EMAIL: 'direct-secretary@test.edu',
      SECRETARIA_PASSWORD: password,
    });
    expect(direct.ok).toBe(true);
    expect(
      await prisma.user.findUnique({
        where: { email: 'direct-secretary@test.edu' },
      }),
    ).toMatchObject({
      institutionId: target.id,
      role: 'SECRETARIA',
    });
    await prisma.institution.update({
      where: { id: target.id },
      data: { activa: false },
    });
    const inactive = await run('seed-secretaria.js', target.id, [], {
      SECRETARIA_EMAIL: 'another-secretary@test.edu',
      SECRETARIA_BOOTSTRAP_PASSWORD: password,
    });
    expect(inactive.ok).toBe(false);
    expect(inactive.stderr).toContain('inactivo');
    expect(await prisma.user.count()).toBe(4);
  });

  it('serializes simultaneous CLI account creation for the last school seat', async () => {
    const target = await school('concurrent', 1);
    const attempts = await Promise.all([
      run('create-teacher.js', target.id, [], {
        TEACHER_EMAIL: 'parallel-a@test.edu',
        TEACHER_PASSWORD: password,
      }),
      seed(target.id, [account('parallel-b@test.edu')]),
    ]);
    expect(attempts.filter((result) => result.ok)).toHaveLength(1);
    expect(attempts.find((result) => !result.ok)?.stderr).toContain('cupos');
    expect(
      await prisma.user.count({ where: { institutionId: target.id } }),
    ).toBe(1);
  });
});
