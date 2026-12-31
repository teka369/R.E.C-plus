import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';
import * as bcrypt from 'bcryptjs';

describe('Platform institution lifecycle', () => {
  let app: INestApplication<App>;
  let token: string;
  let adminId: number;
  const password = 'Test1234!';
  const hash = bcrypt.hashSync(password, 10);
  const suffix = Date.now();
  const school = (label: string) =>
    prisma.institution.create({
      data: {
        nombre: 'Colegio sintético ' + label,
        slug: 'lifecycle-' + suffix + '-' + label,
      },
    });

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication({ forceCloseConnections: true });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });
  beforeEach(async () => {
    const admin = await prisma.user.create({
      data: {
        nombres: 'Admin',
        apellidos: 'Sintético',
        email: 'lifecycle-' + suffix + '@test.edu',
        password: hash,
        role: 'SUPER_ADMIN',
      },
    });
    adminId = admin.id;
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: admin.email, password });
    expect(login.status).toBe(201);
    token = login.body.access_token;
    expect(typeof token).toBe('string');
  });
  afterAll(async () => {
    await app?.close();
  });

  it('never purges a used school even when its active seat count is zero', async () => {
    const inst = await school('history');
    const archived = await prisma.user.create({
      data: {
        institutionId: inst.id,
        nombres: 'Estudiante',
        apellidos: 'Archivado',
        email: 'archived-' + suffix + '@test.edu',
        password: hash,
        role: 'ESTUDIANTE',
        deletedAt: new Date(),
      },
    });
    const grade = await prisma.grade.create({
      data: { institutionId: inst.id, nombre: 'Décimo' },
    });
    const group = await prisma.group.create({
      data: { institutionId: inst.id, gradeId: grade.id, nombre: '10A' },
    });
    const period = await prisma.academicPeriod.create({
      data: {
        institutionId: inst.id,
        nombre: '2026',
        codigo: '2026',
        estado: 'CLOSED',
        fechaInicio: new Date('2026-01-01'),
        fechaFin: new Date('2026-11-30'),
      },
    });
    const record = await prisma.studentGroup.create({
      data: {
        groupId: group.id,
        studentId: archived.id,
        academicPeriodId: period.id,
        status: 'WITHDRAWN',
        endedAt: new Date(),
        deletedAt: new Date(),
      },
    });
    const result = await request(app.getHttpServer())
      .delete('/institutions/' + inst.publicId)
      .set('Authorization', 'Bearer ' + token)
      .send({ confirmationName: inst.nombre });
    const observed = {
      status: result.status,
      school: await prisma.institution.count({ where: { id: inst.id } }),
      archived: await prisma.user.count({ where: { id: archived.id } }),
      enrollment: await prisma.studentGroup.count({ where: { id: record.id } }),
      group: await prisma.group.count({ where: { id: group.id } }),
      period: await prisma.academicPeriod.count({ where: { id: period.id } }),
      audit: await prisma.auditLog.count({
        where: { userId: adminId, action: 'DELETE', institutionId: inst.id },
      }),
    };
    expect(observed).toEqual({
      status: 409,
      school: 1,
      archived: 1,
      enrollment: 1,
      group: 1,
      period: 1,
      audit: 0,
    });
  });

  const remove = (inst: { publicId: string; nombre: string }, auth = token) =>
    request(app.getHttpServer())
      .delete('/institutions/' + inst.publicId)
      .set('Authorization', 'Bearer ' + auth)
      .send({ confirmationName: inst.nombre });
  const update = (inst: { publicId: string }, data: object, auth = token) =>
    request(app.getHttpServer())
      .patch('/institutions/' + inst.publicId)
      .set('Authorization', 'Bearer ' + auth)
      .send(data);
  const list = async () => {
    const response = await request(app.getHttpServer())
      .get('/institutions')
      .set('Authorization', 'Bearer ' + token);
    expect(response.status).toBe(200);
    return response.body as {
      publicId: string;
      usersCount: number;
      canDelete: boolean;
    }[];
  };
  const makeAccount = (
    institutionId: number,
    label: string,
    role: 'SECRETARIA' | 'ESTUDIANTE' | 'PROFESOR' = 'SECRETARIA',
  ) =>
    prisma.user.create({
      data: {
        institutionId,
        nombres: 'Cuenta',
        apellidos: 'Sintética',
        email: label + '-' + suffix + '@test.edu',
        password: hash,
        role,
      },
    });
  const login = async (email: string) => {
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password });
    expect(response.status).toBe(201);
    return response.body.access_token as string;
  };
  const waitForLock = async (pattern: string) => {
    for (let i = 0; i < 100; i++) {
      const [state] = await prisma.$queryRaw<
        { waiting: boolean }[]
      >`SELECT EXISTS(
        SELECT 1 FROM pg_stat_activity WHERE datname=current_database()
          AND wait_event_type='Lock' AND query LIKE ${pattern}
        ) AS waiting`;
      if (state.waiting) return;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error('No se observó la espera de bloqueo esperada');
  };

  it('checks the name on the server, denies tenant roles and preserves unrelated schools', async () => {
    const inst = await school('empty');
    const other = await school('unrelated');
    const secretary = await makeAccount(other.id, 'secretary');
    const secretaryToken = await login(secretary.email);
    const path = '/institutions/' + inst.publicId;
    expect(
      (await list()).find((i) => i.publicId === inst.publicId),
    ).toMatchObject({ usersCount: 0, canDelete: true });
    expect(
      (await list()).find((i) => i.publicId === other.publicId),
    ).toMatchObject({ usersCount: 0, canDelete: false });
    expect((await request(app.getHttpServer()).delete(path)).status).toBe(401);
    expect((await remove(inst, secretaryToken)).status).toBe(403);
    expect((await update(inst, { activa: false }, secretaryToken)).status).toBe(
      403,
    );
    expect(
      (
        await request(app.getHttpServer())
          .delete(path)
          .set('Authorization', 'Bearer ' + token)
      ).status,
    ).toBe(400);
    for (const invalid of [
      { confirmationName: 123 },
      { confirmationName: inst.nombre, force: true },
    ]) {
      expect(
        (
          await request(app.getHttpServer())
            .delete(path)
            .set('Authorization', 'Bearer ' + token)
            .send(invalid)
        ).status,
      ).toBe(400);
    }
    // Historic malformed linked platform identities cannot perform lifecycle
    // operations: neither a new login nor a previously issued malformed JWT.
    const linkedAdmin = await prisma.user.create({
      data: {
        institutionId: other.id,
        nombres: 'Admin',
        apellidos: 'Vinculado',
        email: 'linked-' + suffix + '@test.edu',
        password: hash,
        role: 'SUPER_ADMIN',
      },
    });
    expect(
      (
        await request(app.getHttpServer())
          .post('/auth/login')
          .send({ email: linkedAdmin.email, password })
      ).status,
    ).toBe(401);
    const linkedToken = await app.get(JwtService).signAsync(
      {
        sub: linkedAdmin.id,
        email: linkedAdmin.email,
        role: linkedAdmin.role,
        institutionId: other.id,
        institutionAuthVersion: other.authVersion,
        userAuthVersion: linkedAdmin.authVersion,
      },
      {
        issuer: process.env.JWT_ISSUER,
        audience: process.env.JWT_AUDIENCE,
      },
    );
    expect((await remove(inst, linkedToken)).status).toBe(401);
    expect((await update(inst, { activa: false }, linkedToken)).status).toBe(
      401,
    );
    expect(
      (await update({ publicId: 'no-existe' }, { activa: false }, linkedToken))
        .status,
    ).toBe(401);
    expect((await remove({ ...inst, nombre: 'Incorrecto' })).status).toBe(409);
    expect((await update(inst, { nombre: 'Colegio renombrado' })).status).toBe(
      200,
    );
    expect((await remove(inst)).status).toBe(409);
    const current = { ...inst, nombre: 'Colegio renombrado' };
    const response = await remove(current);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ deleted: true, publicId: inst.publicId });
    expect((await remove(current)).status).toBe(404);
    expect(
      await prisma.institution.findUnique({ where: { id: other.id } }),
    ).not.toBeNull();
    expect(
      await prisma.user.findUnique({ where: { id: secretary.id } }),
    ).toMatchObject({ institutionId: other.id });
    expect(
      await prisma.auditLog.findFirst({
        where: {
          tableName: 'Institution',
          recordId: inst.publicId,
          action: 'DELETE',
          userId: adminId,
          institutionId: inst.id,
        },
      }),
    ).toMatchObject({ oldValues: { nombre: current.nombre, activa: true } });
  });

  it('protects every direct institution reference independently and never nulls a user tenant', async () => {
    const account = await school('account');
    await makeAccount(account.id, 'secretary-only');
    const archived = await school('archived');
    const student = await makeAccount(
      archived.id,
      'archived-only',
      'ESTUDIANTE',
    );
    await prisma.user.update({
      where: { id: student.id },
      data: { deletedAt: new Date() },
    });
    const gradeSchool = await school('grade');
    const grade = await prisma.grade.create({
      data: { institutionId: gradeSchool.id, nombre: '10' },
    });
    const groupSchool = await school('group');
    // Deliberately inconsistent legacy synthetic data isolates the Group FK,
    // which must protect the tenant even when its grade belongs elsewhere.
    await prisma.group.create({
      data: {
        institutionId: groupSchool.id,
        gradeId: grade.id,
        nombre: 'Legacy',
      },
    });
    const subject = await school('subject');
    await prisma.subject.create({
      data: { institutionId: subject.id, nombre: 'Matemáticas' },
    });
    const period = await school('period');
    await prisma.academicPeriod.create({
      data: {
        institutionId: period.id,
        nombre: '2026',
        codigo: '2026',
        estado: 'CLOSED',
        fechaInicio: new Date('2026-01-01'),
        fechaFin: new Date('2026-11-30'),
      },
    });
    const policy = await school('policy');
    await prisma.institutionGradingPolicy.create({
      data: { institutionId: policy.id },
    });
    const schools = [
      account,
      archived,
      gradeSchool,
      groupSchool,
      subject,
      period,
      policy,
    ];
    const census = await list();
    for (const inst of schools) {
      expect(census.find((i) => i.publicId === inst.publicId)).toMatchObject({
        usersCount: 0,
        canDelete: false,
      });
      expect((await remove(inst)).status).toBe(409);
      await expect(
        prisma.institution.delete({ where: { id: inst.id } }),
      ).rejects.toHaveProperty('code', 'P2003');
    }
    expect(
      await prisma.user.findUnique({ where: { id: student.id } }),
    ).toMatchObject({ institutionId: archived.id });
    expect(await prisma.institution.count()).toBe(schools.length);
    const constraints = await prisma.$queryRaw<
      { conname: string; confdeltype: string; convalidated: boolean }[]
    >`SELECT conname::text, confdeltype::text, convalidated FROM pg_constraint WHERE contype='f' AND confrelid='"Institution"'::regclass ORDER BY conname`;
    expect(constraints).toHaveLength(6);
    expect(
      constraints.every((c) => c.confdeltype === 'r' && c.convalidated),
    ).toBe(true);
    expect(
      await prisma.auditLog.count({
        where: { tableName: 'Institution', action: 'DELETE' },
      }),
    ).toBe(0);
  });

  it('suspends and reactivates with audit and preserves accounts without restoring prior sessions', async () => {
    const inst = await school('suspend');
    const secretary = await makeAccount(inst.id, 'suspend-secretary');
    const original = await login(secretary.email);
    expect((await update(inst, { activa: false })).status).toBe(200);
    expect(
      await prisma.institution.findUnique({ where: { id: inst.id } }),
    ).toMatchObject({ activa: false, authVersion: 1 });
    expect(
      await prisma.authSession.count({
        where: { userId: secretary.id, revokedAt: null },
      }),
    ).toBe(0);
    expect((await remove(inst)).status).toBe(409);
    expect(
      await prisma.user.findUnique({ where: { id: secretary.id } }),
    ).not.toBeNull();
    expect((await update(inst, { activa: true })).status).toBe(200);
    expect(
      (
        await request(app.getHttpServer())
          .get('/users/me')
          .set('Authorization', 'Bearer ' + original)
      ).status,
    ).toBe(401);
    const next = await login(secretary.email);
    expect(
      (
        await request(app.getHttpServer())
          .get('/users/me')
          .set('Authorization', 'Bearer ' + next)
      ).status,
    ).toBe(200);
    const audits = await prisma.auditLog.findMany({
      where: {
        institutionId: inst.id,
        userId: adminId,
        action: 'UPDATE',
        tableName: 'Institution',
      },
      orderBy: { id: 'asc' },
    });
    expect(audits).toHaveLength(2);
    expect(audits[0]).toMatchObject({
      oldValues: { activa: true },
      newValues: { activa: false },
    });
    expect(audits[1]).toMatchObject({
      oldValues: { activa: false },
      newValues: { activa: true },
    });
  });

  it('waits for a concurrent new tenant reference and then refuses removal', async () => {
    const inst = await school('race');
    let release!: () => void;
    let acquired!: () => void;
    const held = new Promise<void>((resolve) => {
      acquired = resolve;
    });
    const commit = new Promise<void>((resolve) => {
      release = resolve;
    });
    const writer = prisma.$transaction(
      async (tx) => {
        await tx.subject.create({
          data: { institutionId: inst.id, nombre: 'Concurrente' },
        });
        acquired();
        await commit;
      },
      { timeout: 15000 },
    );
    await held;
    const deleting = remove(inst).then((r) => r);
    try {
      await waitForLock('%FROM "Institution"%FOR UPDATE%');
    } finally {
      release();
      await writer;
    }
    expect((await deleting).status).toBe(409);
    expect(
      await prisma.subject.count({ where: { institutionId: inst.id } }),
    ).toBe(1);
    expect(
      await prisma.institution.findUnique({ where: { id: inst.id } }),
    ).not.toBeNull();
  });

  it('blocks new references while the API deletion is committing its audit', async () => {
    const inst = await school('reverse-race');
    // Pause only the synthetic DELETE audit insert, holding the actual
    // deletion transaction open while another connection attempts a child.
    await prisma.$executeRaw`CREATE FUNCTION rec39_pause_institution_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."tableName"='Institution' AND NEW.action='DELETE' THEN PERFORM pg_advisory_xact_lock(392026); END IF; RETURN NEW; END $$`;
    await prisma.$executeRaw`CREATE TRIGGER rec39_pause_institution_audit BEFORE INSERT ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION rec39_pause_institution_audit()`;
    let release!: () => void;
    let acquired!: () => void;
    const held = new Promise<void>((resolve) => {
      acquired = resolve;
    });
    const commit = new Promise<void>((resolve) => {
      release = resolve;
    });
    const holder = prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(392026)::text`;
        acquired();
        await commit;
      },
      { timeout: 15000 },
    );
    await held;
    const deleting = remove(inst).then((r) => r);
    let inserted: Promise<unknown> | undefined;
    try {
      await waitForLock('%INSERT%AuditLog%');
      inserted = expect(
        prisma.subject.create({
          data: { institutionId: inst.id, nombre: 'No huérfana' },
        }),
      ).rejects.toHaveProperty('code', 'P2003');
      await waitForLock('%INSERT%Subject%');
    } finally {
      release();
      await holder;
      try {
        expect((await deleting).status).toBe(200);
        if (inserted) await inserted;
      } finally {
        await prisma.$executeRaw`DROP TRIGGER IF EXISTS rec39_pause_institution_audit ON "AuditLog"`;
        await prisma.$executeRaw`DROP FUNCTION rec39_pause_institution_audit()`;
      }
    }
    expect(
      await prisma.institution.findUnique({ where: { id: inst.id } }),
    ).toBeNull();
    expect(
      await prisma.subject.count({ where: { institutionId: inst.id } }),
    ).toBe(0);
    expect(
      await prisma.auditLog.count({
        where: {
          institutionId: inst.id,
          action: 'DELETE',
          tableName: 'Institution',
        },
      }),
    ).toBe(1);
  });

  it('revalidates a platform session revoked after JWT validation while acquiring the user lock', async () => {
    const inst = await school('revoked');
    let release!: () => void;
    let acquired!: () => void;
    const held = new Promise<void>((resolve) => {
      acquired = resolve;
    });
    const commit = new Promise<void>((resolve) => {
      release = resolve;
    });
    const revocation = prisma.$transaction(
      async (tx) => {
        await tx.user.update({
          where: { id: adminId },
          data: { authVersion: { increment: 1 } },
        });
        await tx.authSession.updateMany({
          where: { userId: adminId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        acquired();
        await commit;
      },
      { timeout: 15000 },
    );
    await held;
    const deleting = remove(inst).then((r) => r);
    try {
      await waitForLock('%FROM "User"%FOR NO KEY UPDATE%');
    } finally {
      release();
      await revocation;
    }
    expect((await deleting).status).toBe(401);
    expect((await update(inst, { activa: false })).status).toBe(401);
    expect(
      await prisma.institution.findUnique({ where: { id: inst.id } }),
    ).toMatchObject({ activa: true });
  });

  it('rolls back a deletion and a suspension when audit persistence fails', async () => {
    const inst = await school('audit');
    const secretary = await makeAccount(
      (await school('other-audit')).id,
      'other-audit',
    );
    await prisma.$executeRaw`CREATE FUNCTION rec39_fail_institution_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."tableName"='Institution' THEN RAISE EXCEPTION 'synthetic institution audit failure'; END IF; RETURN NEW; END $$`;
    try {
      await prisma.$executeRaw`CREATE TRIGGER rec39_fail_institution_audit BEFORE INSERT ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION rec39_fail_institution_audit()`;
      expect((await remove(inst)).status).toBe(500);
      const other = await prisma.institution.findUniqueOrThrow({
        where: { id: secretary.institutionId! },
      });
      const prior = await login(secretary.email);
      expect((await update(other, { activa: false })).status).toBe(500);
      expect(
        await prisma.institution.findUnique({ where: { id: other.id } }),
      ).toMatchObject({ activa: true, authVersion: 0 });
      expect(
        (
          await request(app.getHttpServer())
            .get('/users/me')
            .set('Authorization', 'Bearer ' + prior)
        ).status,
      ).toBe(200);
      expect(
        await prisma.institution.findUnique({ where: { id: inst.id } }),
      ).not.toBeNull();
      expect(
        await prisma.auditLog.count({ where: { tableName: 'Institution' } }),
      ).toBe(0);
    } finally {
      await prisma.$executeRaw`DROP TRIGGER IF EXISTS rec39_fail_institution_audit ON "AuditLog"`;
      await prisma.$executeRaw`DROP FUNCTION rec39_fail_institution_audit()`;
    }
    expect((await remove(inst)).status).toBe(200);
  });
});
