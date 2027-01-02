import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { createRequestPipes } from '../../src/common/pipes/request-pipes';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';
import * as bcrypt from 'bcryptjs';

const password = 'SyntheticPeriod2027!';
const hash = bcrypt.hashSync(password, 4);
const dates = { fechaInicio: '2027-01-15', fechaFin: '2027-06-30' };

describe('Academic period integrity through both HTTP entrypoints', () => {
  let app: INestApplication<App>;
  let a: { id: number; publicId: string }, b: { id: number; publicId: string };
  let platformId: number, platform: string, secretary: string, student: string;
  let first: number, other: number;
  const login = async (email: string) => {
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password });
    expect(response.status).toBe(201);
    return response.body.access_token as string;
  };
  const create = (body: object, auth = platform) =>
    request(app.getHttpServer())
      .post('/institutions/' + a.publicId + '/periods')
      .set('Authorization', 'Bearer ' + auth)
      .send(body);
  const patch = (id: number, body: object, auth = platform) =>
    request(app.getHttpServer())
      .patch('/institutions/' + a.publicId + '/periods/' + id)
      .set('Authorization', 'Bearer ' + auth)
      .send(body);
  const draft = (body: object, auth = secretary) =>
    request(app.getHttpServer())
      .post('/academic/periods')
      .set('Authorization', 'Bearer ' + auth)
      .send(body);
  const edit = (id: number, body: object, auth = secretary) =>
    request(app.getHttpServer())
      .put('/academic/periods/' + id)
      .set('Authorization', 'Bearer ' + auth)
      .send(body);
  const read = (id: number) =>
    prisma.academicPeriod.findUniqueOrThrow({ where: { id } });
  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication({ forceCloseConnections: true });
    app.useGlobalPipes(...createRequestPipes());
    await app.init();
  });
  beforeEach(async () => {
    a = await prisma.institution.create({
      data: { nombre: 'Colegio Sintético A', slug: 'c42-a' },
    });
    b = await prisma.institution.create({
      data: { nombre: 'Colegio Sintético B', slug: 'c42-b' },
    });
    const admin = await prisma.user.create({
      data: {
        nombres: 'Admin',
        apellidos: 'Sintético',
        email: 'c42-admin@test.edu',
        password: hash,
        passwordExact: true,
        role: 'SUPER_ADMIN',
      },
    });
    platformId = admin.id;
    const sec = await prisma.user.create({
      data: {
        institutionId: a.id,
        nombres: 'Secretaría',
        apellidos: 'Sintética',
        email: 'c42-secretaria@test.edu',
        password: hash,
        passwordExact: true,
        role: 'SECRETARIA',
      },
    });
    const pupil = await prisma.user.create({
      data: {
        institutionId: a.id,
        nombres: 'Alumno',
        apellidos: 'Sintético',
        email: 'c42-student@test.edu',
        password: hash,
        passwordExact: true,
        role: 'ESTUDIANTE',
      },
    });
    platform = await login(admin.email);
    secretary = await login(sec.email);
    student = await login(pupil.email);
    first = (
      await prisma.academicPeriod.create({
        data: {
          institutionId: a.id,
          nombre: 'Anterior',
          codigo: 'A1',
          estado: 'ACTIVE',
          fechaInicio: new Date(dates.fechaInicio),
          fechaFin: new Date(dates.fechaFin),
        },
      })
    ).id;
    other = (
      await prisma.academicPeriod.create({
        data: {
          institutionId: b.id,
          nombre: 'Otro',
          codigo: 'B1',
          estado: 'ACTIVE',
          fechaInicio: new Date(dates.fechaInicio),
          fechaFin: new Date(dates.fechaFin),
        },
      })
    ).id;
  });
  afterAll(async () => {
    await app?.close();
  });

  it('rejects invalid, missing, unexpected and inverted platform fields before closing the current period', async () => {
    for (const body of [
      {
        nombre: 'Nuevo',
        codigo: 'X',
        fechaInicio: '2027-09-01',
        fechaFin: '2027-07-01',
      },
      {
        nombre: 'Nuevo',
        codigo: 'X',
        fechaInicio: '2027-02-30',
        fechaFin: '2027-07-01',
      },
      {
        nombre: 'Nuevo',
        codigo: 'X',
        fechaInicio: '2027-01-15T00:00:00',
        fechaFin: '2027-07-01',
      },
      { nombre: '  ', codigo: 'X', ...dates },
      { nombre: 'Nuevo', codigo: 'X', ...dates, unexpected: true },
      { nombre: 'Nuevo', codigo: 'X', ...dates, tipo: 'UNKNOWN' },
      { nombre: 'Nuevo', codigo: 'X', fechaInicio: dates.fechaInicio },
    ])
      expect((await create(body)).status).toBe(400);
    expect((await read(first)).estado).toBe('ACTIVE');
    expect((await read(other)).estado).toBe('ACTIVE');
    expect(
      await prisma.academicPeriod.count({ where: { institutionId: a.id } }),
    ).toBe(1);
    expect(
      await prisma.auditLog.count({ where: { tableName: 'AcademicPeriod' } }),
    ).toBe(0);
  });

  it('validates merged partial dates, IDs and exact audit; preserves other school', async () => {
    const before = await read(first);
    for (const bad of [
      { fechaFin: '2027-01-01' },
      { fechaInicio: null },
      { fechaFin: '2027-11-31' },
      { estado: 'CLOSED' },
      {},
    ])
      expect((await patch(first, bad)).status).toBe(400);
    expect((await patch(other, { nombre: 'No' })).status).toBe(404);
    expect(
      (await patch(first, { nombre: '  Revisado  ', fechaFin: '2027-07-01' }))
        .status,
    ).toBe(200);
    const updated = await read(first);
    expect(updated.nombre).toBe('Revisado');
    expect(updated.fechaFin.toISOString().slice(0, 10)).toBe('2027-07-01');
    expect(updated.estado).toBe('ACTIVE');
    expect((await read(other)).nombre).toBe('Otro');
    const event = await prisma.auditLog.findFirstOrThrow({
      where: {
        tableName: 'AcademicPeriod',
        recordId: String(first),
        action: 'UPDATE',
      },
    });
    expect(event).toMatchObject({
      userId: platformId,
      institutionId: a.id,
      oldValues: {
        nombre: 'Anterior',
        fechaInicio: before.fechaInicio.toISOString(),
        fechaFin: before.fechaFin.toISOString(),
      },
      newValues: {
        nombre: 'Revisado',
        fechaFin: updated.fechaFin.toISOString(),
      },
    });
  });

  it('school route preserves DRAFT and school scope; rejects inversion, duplicate code and student mutation', async () => {
    expect(
      (
        await draft({
          nombre: 'Draft',
          codigo: 'D1',
          fechaInicio: '2027-09-01',
          fechaFin: '2027-08-01',
        })
      ).status,
    ).toBe(400);
    expect(
      (await draft({ nombre: 'Draft', codigo: 'D1', ...dates }, student))
        .status,
    ).toBe(403);
    const made = await draft({
      nombre: 'Refuerzo',
      codigo: 'D1',
      fechaInicio: '2027-08-01',
      fechaFin: '2027-08-01',
      tipo: 'RECOVERY',
    });
    expect(made.status).toBe(201);
    expect(made.body.estado).toBe('DRAFT');
    expect((await read(first)).estado).toBe('ACTIVE');
    expect((await edit(made.body.id as number, { codigo: 'A1' })).status).toBe(
      400,
    );
    expect((await edit(other, { nombre: 'Cruce' })).status).toBe(404);
    expect((await edit(first, { fechaInicio: '2027-07-01' })).status).toBe(400);
    expect((await edit(first, { fechaFin: '2027-07-01' })).status).toBe(200);
    expect(
      await prisma.auditLog.count({
        where: { tableName: 'AcademicPeriod', institutionId: a.id },
      }),
    ).toBe(2);
  });

  it('activation of legacy inverted period is rejected before closing current; valid create preserves other tenant', async () => {
    const invalid = await prisma.academicPeriod.create({
      data: {
        institutionId: a.id,
        nombre: 'Legado',
        codigo: 'LEGACY',
        estado: 'DRAFT',
        fechaInicio: new Date('2027-09-01'),
        fechaFin: new Date('2027-08-01'),
      },
    });
    const r = await request(app.getHttpServer())
      .patch(
        '/institutions/' + a.publicId + '/periods/' + invalid.id + '/activate',
      )
      .set('Authorization', 'Bearer ' + platform);
    expect(r.status).toBe(400);
    expect((await read(first)).estado).toBe('ACTIVE');
    const fixed = await patch(invalid.id, { fechaFin: '2027-09-01' });
    expect(fixed.status).toBe(200);
    const made = await create({
      nombre: 'Nuevo',
      codigo: 'NEXT',
      fechaInicio: '2027-07-01',
      fechaFin: '2027-12-01',
    });
    expect(made.status).toBe(201);
    expect((await read(first)).estado).toBe('CLOSED');
    expect((await read(other)).estado).toBe('ACTIVE');
  });

  it('T015 automatic closure captures only the correct school rule; old closures are not backfilled', async () => {
    await prisma.institutionGradingPolicy.create({
      data: {
        institutionId: a.id,
        gradingMode: 'COMPETENCY',
        competencyWeights: { COGNITIVE: 70, PROCEDURAL: 30 },
      },
    });
    await prisma.institutionGradingPolicy.create({
      data: {
        institutionId: b.id,
        gradingMode: 'COMPETENCY',
        competencyWeights: { COGNITIVE: 100 },
      },
    });
    const legacy = await prisma.academicPeriod.create({
      data: {
        institutionId: a.id,
        nombre: 'Histórico sin regla',
        codigo: 'HIST',
        estado: 'CLOSED',
        fechaInicio: new Date('2026-01-01'),
        fechaFin: new Date('2026-06-30'),
      },
    });
    const made = await create({ nombre: 'Nuevo', codigo: 'NEXT', ...dates });
    expect(made.status).toBe(201);
    const captured = (await read(first)).closedGradingPolicy;
    expect(captured).toMatchObject({
      status: 'FROZEN',
      gradingMode: 'COMPETENCY',
      competencyWeights: { COGNITIVE: 70, PROCEDURAL: 30 },
    });
    expect((await read(other)).closedGradingPolicy).toBeNull();
    expect((await read(legacy.id)).closedGradingPolicy).toBeNull();
    const legacyActivate = await request(app.getHttpServer())
      .put('/academic/periods/' + legacy.id + '/activate')
      .set('Authorization', 'Bearer ' + secretary);
    expect(legacyActivate.status).toBe(200);
    expect((await read(legacy.id)).closedGradingPolicy).toEqual({
      version: 1,
      status: 'UNVERIFIED',
    });
    const close = await request(app.getHttpServer())
      .patch('/institutions/' + a.publicId + '/periods/' + legacy.id + '/close')
      .set('Authorization', 'Bearer ' + platform);
    expect(close.status).toBe(200);
    expect((await read(legacy.id)).closedGradingPolicy).toEqual({
      version: 1,
      status: 'UNVERIFIED',
    });
    expect((await read(first)).closedGradingPolicy).toEqual(captured);
  });

  it('T015 policy update and closure are serialized by the institution lock', async () => {
    await prisma.institutionGradingPolicy.create({
      data: {
        institutionId: a.id,
        gradingMode: 'COMPETENCY',
        competencyWeights: { COGNITIVE: 100 },
      },
    });
    const [closed, changed] = await Promise.all([
      request(app.getHttpServer())
        .put('/academic/periods/' + first + '/close')
        .set('Authorization', 'Bearer ' + secretary),
      request(app.getHttpServer())
        .put('/academic/grading-policy')
        .set('Authorization', 'Bearer ' + secretary)
        .send({
          gradingMode: 'COMPETENCY',
          competencyWeights: { PROCEDURAL: 100 },
        }),
    ]);
    expect([closed.status, changed.status]).toEqual([200, 200]);
    const logs = await prisma.auditLog.findMany({
      where: {
        institutionId: a.id,
        tableName: { in: ['AcademicPeriod', 'InstitutionGradingPolicy'] },
      },
      orderBy: { id: 'asc' },
    });
    expect(logs).toHaveLength(2);
    const firstWasClose = logs[0].tableName === 'AcademicPeriod';
    expect((await read(first)).closedGradingPolicy).toMatchObject({
      status: 'FROZEN',
      competencyWeights: {
        COGNITIVE: firstWasClose ? 100 : 0,
        PROCEDURAL: firstWasClose ? 0 : 100,
      },
    });
    expect((await read(other)).estado).toBe('ACTIVE');
  });

  it('T015 invalid active competency policy rolls back replacement activation', async () => {
    await prisma.institutionGradingPolicy.create({
      data: {
        institutionId: a.id,
        gradingMode: 'COMPETENCY',
        competencyWeights: { COGNITIVE: 99 },
      },
    });
    expect(
      (await create({ nombre: 'No confirmar', codigo: 'NO', ...dates })).status,
    ).toBe(409);
    expect(await read(first)).toMatchObject({
      estado: 'ACTIVE',
      closedGradingPolicy: null,
    });
    expect(
      await prisma.academicPeriod.count({ where: { institutionId: a.id } }),
    ).toBe(1);
    expect(
      await prisma.auditLog.count({ where: { tableName: 'AcademicPeriod' } }),
    ).toBe(0);
  });

  it('audit failure rolls back an edit and a replacement activation', async () => {
    const before = await read(first);
    await prisma.$executeRaw`CREATE FUNCTION rec42_fail_period_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."tableName"='AcademicPeriod' THEN RAISE EXCEPTION 'synthetic audit failure'; END IF; RETURN NEW; END $$`;
    await prisma.$executeRaw`CREATE TRIGGER rec42_fail_period_audit BEFORE INSERT ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION rec42_fail_period_audit()`;
    try {
      expect((await patch(first, { nombre: 'No confirmar' })).status).toBe(500);
      expect((await read(first)).nombre).toBe(before.nombre);
      expect(
        (await create({ nombre: 'No confirmar', codigo: 'NO', ...dates }))
          .status,
      ).toBe(500);
      expect((await read(first)).estado).toBe('ACTIVE');
      expect(
        await prisma.academicPeriod.count({ where: { institutionId: a.id } }),
      ).toBe(1);
    } finally {
      await prisma.$executeRaw`DROP TRIGGER IF EXISTS rec42_fail_period_audit ON "AuditLog"`;
      await prisma.$executeRaw`DROP FUNCTION rec42_fail_period_audit()`;
    }
  });
  it('serializes partial date edits across both APIs and never commits an inverted combined range', async () => {
    const results = await Promise.all([
      patch(first, { fechaInicio: '2027-05-01' }),
      edit(first, { fechaFin: '2027-04-01' }),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 400]);
    const saved = await read(first);
    expect(saved.fechaInicio.getTime()).toBeLessThanOrEqual(
      saved.fechaFin.getTime(),
    );
    expect(
      await prisma.auditLog.count({
        where: {
          tableName: 'AcademicPeriod',
          recordId: String(first),
          action: 'UPDATE',
        },
      }),
    ).toBe(1);
  });

  it('rejects a platform actor revoked after request authentication but before mutation lock', async () => {
    let acquired!: () => void;
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      acquired = resolve;
    });
    const commit = new Promise<void>((resolve) => {
      release = resolve;
    });
    const revoke = prisma.$transaction(
      async (tx) => {
        await tx.user.update({
          where: { id: platformId },
          data: { authVersion: { increment: 1 } },
        });
        await tx.authSession.updateMany({
          where: { userId: platformId },
          data: { revokedAt: new Date() },
        });
        acquired();
        await commit;
      },
      { timeout: 15000 },
    );
    await held;
    const pending = patch(first, { nombre: 'Revocado' }).then((res) => res);
    try {
      let waiting = false;
      for (let i = 0; i < 100; i++) {
        const [result] = await prisma.$queryRaw<{ waiting: boolean }[]>`
          SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%FROM "User"%FOR NO KEY UPDATE%') AS waiting
        `;
        if (result.waiting) {
          waiting = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      expect(waiting).toBe(true);
    } finally {
      release();
      await revoke;
    }
    expect((await pending).status).toBe(401);
    expect((await read(first)).nombre).toBe('Anterior');
    expect(
      await prisma.auditLog.count({
        where: { tableName: 'AcademicPeriod', recordId: String(first) },
      }),
    ).toBe(0);
  });
});
