import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { SanitizeInputPipe } from '../../src/common/pipes/sanitize-input.pipe';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';
import * as bcrypt from 'bcryptjs';
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { lockInstitution } from '../../src/common/institution-lock';

const TEST_PASSWORD = 'Test1234!';
const HASHED_PASSWORD = bcrypt.hashSync(TEST_PASSWORD, 10);

interface TenantFixture {
  institution: { id: number };
  profesor: { id: number; email: string };
  estudiante: { id: number; email: string };
  grade: { id: number };
  group: { id: number };
  subject: { id: number };
  period: { id: number };
  profesorToken: string;
  estudianteToken: string;
}

async function loginUser(
  app: INestApplication<App>,
  email: string,
): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ email, password: TEST_PASSWORD });
  expect(res.status).toBe(201);
  return res.body.access_token;
}

async function buildTenant(
  app: INestApplication<App>,
  label: string,
  runId: number,
): Promise<TenantFixture> {
  const institution = await prisma.institution.create({
    data: {
      nombre: `Colegio ${label} ${runId}`,
      slug: `colegio-${label.toLowerCase()}-${runId}`,
    },
  });

  const profesor = await prisma.user.create({
    data: {
      institutionId: institution.id,
      nombres: 'Docente',
      apellidos: label,
      email: `docente.${label.toLowerCase()}.${runId}@test.edu`,
      password: HASHED_PASSWORD,
      role: 'PROFESOR',
    },
  });

  const estudiante = await prisma.user.create({
    data: {
      institutionId: institution.id,
      nombres: 'Alumno',
      apellidos: label,
      email: `alumno.${label.toLowerCase()}.${runId}@test.edu`,
      password: HASHED_PASSWORD,
      role: 'ESTUDIANTE',
    },
  });

  const grade = await prisma.grade.create({
    data: {
      institutionId: institution.id,
      nombre: `Grado ${label}`,
    },
  });

  const group = await prisma.group.create({
    data: {
      institutionId: institution.id,
      nombre: `Grupo ${label}`,
      gradeId: grade.id,
    },
  });

  const subject = await prisma.subject.create({
    data: {
      institutionId: institution.id,
      nombre: `Materia ${label}`,
    },
  });

  const period = await prisma.academicPeriod.create({
    data: {
      institutionId: institution.id,
      nombre: `Periodo ${label}`,
      codigo: `P-${label}-${runId}`,
      estado: 'ACTIVE',
      fechaInicio: new Date('2026-01-01'),
      fechaFin: new Date('2026-12-31'),
    },
  });

  await prisma.groupSubject.create({
    data: {
      groupId: group.id,
      subjectId: subject.id,
      academicPeriodId: period.id,
    },
  });
  await prisma.teacherAssignment.create({
    data: {
      teacherId: profesor.id,
      groupId: group.id,
      subjectId: subject.id,
    },
  });

  await prisma.studentGroup.create({
    data: {
      studentId: estudiante.id,
      groupId: group.id,
      academicPeriodId: period.id,
    },
  });

  const profesorToken = await loginUser(app, profesor.email);
  const estudianteToken = await loginUser(app, estudiante.email);

  return {
    institution,
    profesor,
    estudiante,
    grade,
    group,
    subject,
    period,
    profesorToken,
    estudianteToken,
  };
}

describe('Materials integration', () => {
  let app: INestApplication<App> | undefined;
  let tenantA: TenantFixture;
  let tenantB: TenantFixture;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({ forceCloseConnections: true });
    app.useGlobalPipes(
      new SanitizeInputPipe(),
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  beforeEach(async () => {
    const runId = Date.now();
    tenantA = await buildTenant(app, 'A', runId);
    tenantB = await buildTenant(app, 'B', runId);
  });

  afterAll(async () => {
    await app?.close();
  });

  function publicationRequests(f: TenantFixture, title = 'Recurso de prueba') {
    const body = { groupId: f.group.id, subjectId: f.subject.id, title };
    const post = (route: string, payload: object) =>
      request(app!.getHttpServer())
        .post(route)
        .set('Authorization', 'Bearer ' + f.profesorToken)
        .send(payload);
    return {
      material: () =>
        post('/materials/study', {
          ...body,
          type: 'LINK',
          visibility: 'GROUP',
          resourceUrl: 'https://example.com/qa',
        }),
      syllabus: () => post('/materials/syllabi', { ...body, status: 'ACTIVO' }),
    };
  }

  it('P0 material and syllabus reject an ambiguous period, preserving optional provenance', async () => {
    const a = tenantA;
    const b = tenantB;
    const offering = await prisma.academicOffering.create({
      data: {
        groupId: a.group.id,
        subjectId: a.subject.id,
        academicPeriodId: a.period.id,
      },
    });
    const second = await prisma.academicPeriod.create({
      data: {
        institutionId: a.institution.id,
        nombre: 'Otro activo',
        codigo: 'P-duplicate',
        estado: 'ACTIVE',
        fechaInicio: new Date('2026-02-01'),
        fechaFin: new Date('2026-12-31'),
      },
    });
    const other = await prisma.academicOffering.create({
      data: {
        groupId: a.group.id,
        subjectId: a.subject.id,
        academicPeriodId: second.id,
      },
    });
    const own = publicationRequests(a);
    const foreign = publicationRequests(b);
    const who = { teacherId: a.profesor.id };
    const notices = () =>
      prisma.notification.count({
        where: { userId: a.estudiante.id, type: 'MATERIAL' },
      });
    expect([
      (await own.material()).status,
      (await own.syllabus()).status,
    ]).toEqual([409, 409]);
    expect(await prisma.studyMaterial.count({ where: who })).toBe(0);
    expect(await prisma.syllabus.count({ where: who })).toBe(0);
    expect(await notices()).toBe(0);
    expect([
      (await foreign.material()).status,
      (await foreign.syllabus()).status,
    ]).toEqual([201, 201]);
    // Explicitly repair only the fixture; current offering is unambiguous.
    await prisma.academicPeriod.update({
      where: { id: second.id },
      data: { estado: 'CLOSED' },
    });
    const material = await own.material();
    const syllabus = await own.syllabus();
    expect(material.status).toBe(201);
    expect(syllabus.status).toBe(201);
    expect(material.body.academicOfferingId).toBe(offering.id);
    expect(syllabus.body).toMatchObject({
      academicPeriodId: a.period.id,
      academicOfferingId: offering.id,
    });
    expect(await notices()).toBe(2);
    expect(
      await prisma.academicOffering.findUnique({ where: { id: other.id } }),
    ).toEqual(other);
    // Retired offering must not be linked to newly published content.
    // Existing curriculum grant remains, so missing optional link is allowed.
    await prisma.academicOffering.update({
      where: { id: offering.id },
      data: { isActive: false },
    });
    const retired = await own.material();
    const retiredSyllabus = await own.syllabus();
    expect(retired.status).toBe(201);
    expect(retiredSyllabus.status).toBe(201);
    expect(retired.body.academicOfferingId).toBeNull();
    expect(retiredSyllabus.body).toMatchObject({
      academicPeriodId: a.period.id,
      academicOfferingId: null,
    });
    await prisma.academicPeriod.update({
      where: { id: a.period.id },
      data: { estado: 'CLOSED' },
    });
    const legacy = await own.material();
    const legacySyllabus = await own.syllabus();
    expect(legacy.status).toBe(201);
    expect(legacySyllabus.status).toBe(201);
    expect(legacy.body.academicOfferingId).toBeNull();
    expect(legacySyllabus.body).toMatchObject({
      academicPeriodId: null,
      academicOfferingId: null,
    });
    expect(
      await prisma.studyMaterial.findUnique({
        where: { id: material.body.id },
      }),
    ).toMatchObject({ academicOfferingId: offering.id });
  });

  it('P0 material publication waits for concurrent curriculum retirement and rejects without side effects', async () => {
    const a = tenantA;
    // Retire the link inside the same exclusive institution lock that
    // curriculum writers take. MVCC alone would let an unlocked reader
    // observe the old active assignment.
    const create = () =>
      publicationRequests(a, 'No publicar')
        .material()
        .then((r) => r);
    let pending: ReturnType<typeof create> | undefined;
    let finished = false;
    let waiting = false;
    try {
      await prisma.$transaction(
        async (tx) => {
          await lockInstitution(tx, a.institution.id);
          await tx.groupSubject.updateMany({
            where: { groupId: a.group.id, subjectId: a.subject.id },
            data: { isActive: false },
          });
          pending = create().finally(() => {
            finished = true;
          });
          for (let i = 0; i < 100; i++) {
            const [state] = await prisma.$queryRaw<{ waiting: boolean }[]>`
            SELECT EXISTS(SELECT 1 FROM pg_stat_activity
              WHERE datname=current_database() AND pid <> pg_backend_pid()
              AND wait_event_type='Lock' AND query LIKE '%FROM "Institution"%FOR SHARE%') AS waiting`;
            if (state.waiting) {
              waiting = true;
              break;
            }
            if (finished) break;
            await new Promise((resolve) => setTimeout(resolve, 50));
          }
        },
        { timeout: 15000 },
      );
      expect(waiting).toBe(true);
      expect((await pending)?.status).toBe(403);
    } finally {
      await pending;
    }
    expect(
      await prisma.studyMaterial.count({ where: { teacherId: a.profesor.id } }),
    ).toBe(0);
    expect(
      await prisma.notification.count({
        where: { userId: a.estudiante.id, type: 'MATERIAL' },
      }),
    ).toBe(0);
  });

  it('P0 failure to persist offering provenance never leaves an unlinked material or sends notices', async () => {
    const a = tenantA;
    await prisma.academicOffering.create({
      data: {
        groupId: a.group.id,
        subjectId: a.subject.id,
        academicPeriodId: a.period.id,
      },
    });
    // Test-only, scoped failure when the material link is persisted.
    // Old two-step creation commits an unlinked row and swallows the failure.
    await prisma.$executeRaw`CREATE FUNCTION rec67_reject_material_link() RETURNS trigger AS $$
      BEGIN
        IF NEW.title = 'REC67 fallo sintético' AND NEW."academicOfferingId" IS NOT NULL THEN
          RAISE EXCEPTION 'REC67 synthetic provenance failure';
        END IF;
        RETURN NEW;
      END; $$ LANGUAGE plpgsql`;
    await prisma.$executeRaw`CREATE TRIGGER rec67_reject_material_link BEFORE INSERT OR UPDATE ON "StudyMaterial"
      FOR EACH ROW EXECUTE FUNCTION rec67_reject_material_link()`;
    try {
      const result = await publicationRequests(
        a,
        'REC67 fallo sintético',
      ).material();
      expect(result.status).toBe(500);
      expect(
        await prisma.studyMaterial.count({
          where: { teacherId: a.profesor.id },
        }),
      ).toBe(0);
      expect(
        await prisma.notification.count({
          where: { userId: a.estudiante.id, type: 'MATERIAL' },
        }),
      ).toBe(0);
    } finally {
      await prisma.$executeRaw`DROP TRIGGER rec67_reject_material_link ON "StudyMaterial"`;
      await prisma.$executeRaw`DROP FUNCTION rec67_reject_material_link()`;
    }
    expect((await publicationRequests(a).material()).status).toBe(201);
  });

  it('group information writes require the school’s current director', async () => {
    const a = tenantA;
    const b = tenantB;
    const path = `/materials/groups/${a.group.id}/info`;
    const write = (token: string, summary: string) =>
      request(app!.getHttpServer())
        .put(path)
        .set('Authorization', `Bearer ${token}`)
        .send({ summary, highlights: ['Avance del grupo'] });

    // A teacher with a subject assignment is not necessarily the director.
    expect((await write(a.profesorToken, 'Sin dirección')).status).toBe(403);
    expect((await write(b.profesorToken, 'Otro colegio')).status).toBe(404);
    expect((await write(a.estudianteToken, 'Estudiante')).status).toBe(403);
    expect(
      await prisma.groupInfo.findUnique({ where: { groupId: a.group.id } }),
    ).toBeNull();

    // Fixture: the director has already been assigned by Secretaría.
    await prisma.group.update({
      where: { id: a.group.id },
      data: { directorId: a.profesor.id },
    });
    const saved = await write(a.profesorToken, 'Resumen verificado');
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({
      groupId: a.group.id,
      summary: 'Resumen verificado',
      highlights: ['Avance del grupo'],
    });
    expect((await write(b.profesorToken, 'Sobrescritura')).status).toBe(404);
    await prisma.group.update({
      where: { id: a.group.id },
      data: { directorId: null },
    });
    expect((await write(a.profesorToken, 'Director anterior')).status).toBe(
      403,
    );
    expect(
      await prisma.groupInfo.findUnique({ where: { groupId: a.group.id } }),
    ).toMatchObject({
      summary: 'Resumen verificado',
    });
    expect(
      await prisma.groupInfo.findUnique({ where: { groupId: b.group.id } }),
    ).toBeNull();
  });

  it('validates group info collections without partial changes and returns numeric zero in all reads', async () => {
    const a = tenantA;
    await prisma.group.update({
      where: { id: a.group.id },
      data: { directorId: a.profesor.id },
    });
    const route = `/materials/groups/${a.group.id}/info`;
    const write = (body: object) =>
      request(app!.getHttpServer())
        .put(route)
        .set('Authorization', `Bearer ${a.profesorToken}`)
        .send(body);
    const read = (path: string, token = a.estudianteToken) =>
      request(app!.getHttpServer())
        .get(path)
        .set('Authorization', `Bearer ${token}`);
    const original = {
      summary: 'Original',
      highlights: ['Avance'],
      metrics: { asistencia: 0, promedio_general: 0 },
      links: ['https://fixture.invalid/info'],
    };
    const saved = await write(original);
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject(original);

    for (const invalid of [
      { highlights: null },
      { links: null },
      { highlights: [123] },
      { metrics: [] },
    ]) {
      expect((await write({ summary: 'No guardar', ...invalid })).status).toBe(
        400,
      );
    }
    const after = await read(route);
    expect(after.status).toBe(200);
    expect(after.body).toMatchObject(original);
    const leaguePath = `/materials/grades/${a.grade.id}/leagues`;
    const leagues = await read(leaguePath);
    expect(leagues.status).toBe(200);
    expect(leagues.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ groupId: a.group.id, info: original }),
      ]),
    );
    expect((await read(route, tenantB.estudianteToken)).status).toBe(404);
    const foreignLeagues = await read(leaguePath, tenantB.estudianteToken);
    expect(foreignLeagues.status).toBe(200);
    expect(foreignLeagues.body).toEqual([]);

    const preserved = await write({ summary: 'Nuevo' });
    expect(preserved.status).toBe(200);
    expect(preserved.body).toMatchObject({ ...original, summary: 'Nuevo' });
    const cleared = await write({ highlights: [], links: [], metrics: {} });
    expect(cleared.status).toBe(200);
    expect(cleared.body).toMatchObject({
      summary: 'Nuevo',
      highlights: [],
      links: [],
      metrics: {},
    });
  });

  it('limits legacy free-text group information to current authorized groups in both readers', async () => {
    const a = tenantA;
    const b = tenantB;
    const peer = await prisma.group.create({
      data: {
        institutionId: a.institution.id,
        gradeId: a.grade.id,
        nombre: 'Grupo compañero',
      },
    });
    const differentGrade = await prisma.grade.create({
      data: { institutionId: a.institution.id, nombre: 'Otro grado' },
    });
    const other = await prisma.group.create({
      data: {
        institutionId: a.institution.id,
        gradeId: differentGrade.id,
        nombre: 'Otro grupo',
      },
    });
    // Synthetic, distinguishable documents; no references to actual pupils.
    for (const groupId of [a.group.id, peer.id, other.id, b.group.id]) {
      await prisma.groupInfo.create({
        data: {
          groupId,
          summary: `Resumen reservado ${groupId}`,
          infoHighlights: { create: { texto: `Detalle ${groupId}` } },
          infoLinks: {
            create: {
              titulo: 'Documento',
              url: `https://fixture.invalid/${groupId}`,
            },
          },
          infoMetrics: { create: { etiqueta: 'asistencia', valor: '0' } },
        },
      });
    }
    const secretaria = await prisma.user.create({
      data: {
        institutionId: a.institution.id,
        nombres: 'Secretaría',
        apellidos: 'Fixture',
        email: `secretaria.groupinfo.${a.institution.id}@test.edu`,
        password: HASHED_PASSWORD,
        role: 'SECRETARIA',
      },
    });
    const admin = await loginUser(app!, secretaria.email);
    const detail = (token: string, groupId: number) =>
      request(app!.getHttpServer())
        .get(`/materials/groups/${groupId}/info`)
        .set('Authorization', `Bearer ${token}`);
    const gradeList = (token: string, gradeId = a.grade.id) =>
      request(app!.getHttpServer())
        .get(`/materials/grades/${gradeId}/leagues`)
        .set('Authorization', `Bearer ${token}`);
    const expectGroups = async (
      token: string,
      ids: number[],
      gradeId = a.grade.id,
    ) => {
      const res = await gradeList(token, gradeId);
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(ids.length);
      expect(res.body).toEqual(
        expect.arrayContaining(
          ids.map((id) =>
            expect.objectContaining({
              groupId: id,
              info: {
                summary: `Resumen reservado ${id}`,
                highlights: [`Detalle ${id}`],
                links: [`https://fixture.invalid/${id}`],
                metrics: { asistencia: 0 },
              },
            }),
          ),
        ),
      );
    };
    // Same-grade peers do not get free-text documents from one another.
    for (const token of [a.profesorToken, a.estudianteToken]) {
      expect((await detail(token, a.group.id)).status).toBe(200);
      for (const id of [peer.id, other.id, b.group.id]) {
        const res = await detail(token, id);
        expect(res.status).toBe(404);
        expect(res.body).not.toHaveProperty('summary');
      }
      await expectGroups(token, [a.group.id]);
      await expectGroups(token, [], differentGrade.id);
      await expectGroups(token, [], b.grade.id);
    }
    // Secretariat still reviews all documents in its own school.
    await expectGroups(admin, [a.group.id, peer.id]);
    await expectGroups(admin, [other.id], differentGrade.id);
    expect((await detail(admin, peer.id)).status).toBe(200);
    expect((await detail(admin, b.group.id)).status).toBe(404);
    await expectGroups(admin, [], b.grade.id);
    // Current group direction grants access even without a subject assignment.
    await prisma.group.update({
      where: { id: peer.id },
      data: { directorId: a.profesor.id },
    });
    expect((await detail(a.profesorToken, peer.id)).status).toBe(200);
    await expectGroups(a.profesorToken, [a.group.id, peer.id]);
    // Both grants must disappear when direction/curriculum is withdrawn.
    await prisma.group.update({
      where: { id: peer.id },
      data: { directorId: null },
    });
    await prisma.groupSubject.update({
      where: {
        groupId_subjectId: { groupId: a.group.id, subjectId: a.subject.id },
      },
      data: { isActive: false },
    });
    expect((await detail(a.profesorToken, a.group.id)).status).toBe(404);
    expect((await detail(a.profesorToken, peer.id)).status).toBe(404);
    await expectGroups(a.profesorToken, []);
    // A retained membership row is history, not authorization.
    await prisma.studentGroup.update({
      where: {
        studentId_groupId_academicPeriodId: {
          studentId: a.estudiante.id,
          groupId: a.group.id,
          academicPeriodId: a.period.id,
        },
      },
      data: { status: 'WITHDRAWN', endedAt: new Date() },
    });
    await prisma.studentGroup.create({
      data: {
        studentId: a.estudiante.id,
        groupId: peer.id,
        academicPeriodId: a.period.id,
      },
    });
    expect((await detail(a.estudianteToken, a.group.id)).status).toBe(404);
    expect((await detail(a.estudianteToken, peer.id)).status).toBe(200);
    await expectGroups(a.estudianteToken, [peer.id]);
    await prisma.academicPeriod.update({
      where: { id: a.period.id },
      data: { estado: 'CLOSED' },
    });
    expect((await detail(a.estudianteToken, peer.id)).status).toBe(404);
    await expectGroups(a.estudianteToken, []);
    // No disclosure across tenant or deletion of any retained manual data.
    expect((await detail(b.estudianteToken, peer.id)).status).toBe(404);
    await expectGroups(b.estudianteToken, []);
    expect(
      await prisma.groupInfo.count({
        where: { groupId: { in: [a.group.id, peer.id, other.id, b.group.id] } },
      }),
    ).toBe(4);
    await expectGroups(admin, [a.group.id, peer.id]);
  });

  it('rolls back summary, highlights, metrics and links when a child write fails', async () => {
    const a = tenantA;
    await prisma.group.update({
      where: { id: a.group.id },
      data: { directorId: a.profesor.id },
    });
    const route = `/materials/groups/${a.group.id}/info`;
    const write = (body: object) =>
      request(app!.getHttpServer())
        .put(route)
        .set('Authorization', `Bearer ${a.profesorToken}`)
        .send(body);
    const original = {
      summary: 'Original',
      highlights: ['Original highlight'],
      metrics: { asistencia: 80 },
      links: ['https://fixture.invalid/original'],
    };
    expect((await write(original)).status).toBe(200);
    await prisma.$executeRaw`
      CREATE FUNCTION fail_group_info_link() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.url = 'https://fixture.invalid/fail' THEN
        RAISE EXCEPTION 'synthetic group info failure';
      END IF; RETURN NEW; END $$`;
    try {
      await prisma.$executeRaw`
        CREATE TRIGGER fail_group_info_link BEFORE INSERT ON "GroupInfoLink"
        FOR EACH ROW EXECUTE FUNCTION fail_group_info_link()`;
      const failed = await write({
        summary: 'Changed',
        highlights: ['Changed highlight'],
        metrics: { asistencia: 90 },
        links: ['https://fixture.invalid/fail'],
      });
      expect(failed.status).toBeGreaterThanOrEqual(400);
      const after = await request(app!.getHttpServer())
        .get(route)
        .set('Authorization', `Bearer ${a.profesorToken}`);
      expect(after.status).toBe(200);
      expect(after.body).toMatchObject(original);
    } finally {
      await prisma.$executeRaw`DROP TRIGGER IF EXISTS fail_group_info_link ON "GroupInfoLink"`;
      await prisma.$executeRaw`DROP FUNCTION IF EXISTS fail_group_info_link()`;
    }
  });

  it('rechecks director after waiting on a concurrent group reassignment', async () => {
    const a = tenantA;
    await prisma.group.update({
      where: { id: a.group.id },
      data: { directorId: a.profesor.id },
    });
    const route = `/materials/groups/${a.group.id}/info`;
    const write = (summary: string) =>
      request(app!.getHttpServer())
        .put(route)
        .set('Authorization', `Bearer ${a.profesorToken}`)
        .send({ summary, highlights: [summary] });
    expect((await write('Original')).status).toBe(200);
    let acquired!: () => void;
    let release!: () => void;
    const held = new Promise<void>((resolve) => (acquired = resolve));
    const commit = new Promise<void>((resolve) => (release = resolve));
    const reassignment = prisma.$transaction(
      async (tx) => {
        // Simulate the group row UPDATE performed by Secretaría.
        await tx.group.update({
          where: { id: a.group.id },
          data: { directorId: null },
        });
        acquired();
        await commit;
      },
      { timeout: 15000 },
    );
    await held;
    const pending = write('Stale director').then((res) => res);
    try {
      let waiting = false;
      for (let i = 0; i < 100; i++) {
        const [result] = await prisma.$queryRaw<{ waiting: boolean }[]>`
          SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE datname=current_database()
            AND wait_event_type='Lock' AND query LIKE '%FROM "Group"%FOR NO KEY UPDATE%') AS waiting`;
        if (result.waiting) {
          waiting = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      expect(waiting).toBe(true);
    } finally {
      release();
      await reassignment;
    }
    expect((await pending).status).toBe(403);
    const after = await prisma.groupInfo.findUnique({
      where: { groupId: a.group.id },
      include: { infoHighlights: true },
    });
    expect(after).toMatchObject({
      summary: 'Original',
      infoHighlights: [{ texto: 'Original' }],
    });
  });

  it('P0 dashboard counts all scoped materials and temarios, grade visibility and no enrollment without sending content', async () => {
    const a = tenantA,
      b = tenantB;
    const second = await prisma.group.create({
      data: {
        institutionId: a.institution.id,
        gradeId: a.grade.id,
        nombre: 'Otro grupo',
      },
    });
    await prisma.groupSubject.create({
      data: {
        groupId: second.id,
        subjectId: a.subject.id,
        academicPeriodId: a.period.id,
      },
    });
    await prisma.teacherAssignment.create({
      data: {
        teacherId: a.profesor.id,
        groupId: second.id,
        subjectId: a.subject.id,
      },
    });
    const other = await prisma.user.create({
      data: {
        institutionId: a.institution.id,
        nombres: 'Otro',
        apellidos: 'Docente',
        email: `dashboard.other.${Date.now()}@test.edu`,
        password: HASHED_PASSWORD,
        role: 'PROFESOR',
      },
    });
    const own = {
      groupId: a.group.id,
      subjectId: a.subject.id,
      teacherId: a.profesor.id,
      type: 'LINK' as const,
      title: 'Material sintético',
      resourceUrl: 'https://example.com/test',
    };
    await prisma.studyMaterial.createMany({
      data: Array.from({ length: 25 }, () => ({ ...own, visibility: 'GROUP' })),
    });
    await prisma.studyMaterial.createMany({
      data: [
        { ...own, groupId: second.id, visibility: 'GRADE' },
        { ...own, groupId: second.id, visibility: 'GROUP' },
        { ...own, teacherId: other.id, visibility: 'GROUP' },
        { ...own, visibility: 'GROUP', deletedAt: new Date() },
        {
          groupId: b.group.id,
          subjectId: b.subject.id,
          teacherId: b.profesor.id,
          title: 'Material ajeno',
          type: 'LINK',
          visibility: 'GRADE',
        },
      ],
    });
    const syllabus = {
      groupId: a.group.id,
      subjectId: a.subject.id,
      teacherId: a.profesor.id,
      title: 'Temario sintético',
      status: 'ACTIVO' as const,
      content: 'Contenido que no se descarga',
    };
    await prisma.syllabus.createMany({
      data: [
        ...Array.from({ length: 5 }, () => syllabus),
        { ...syllabus, groupId: second.id },
        { ...syllabus, teacherId: other.id },
        {
          groupId: b.group.id,
          subjectId: b.subject.id,
          teacherId: b.profesor.id,
          title: 'Ajeno',
          status: 'ACTIVO',
        },
      ],
    });
    const get = (token: string) =>
      request(app!.getHttpServer())
        .get('/materials/dashboard-summary')
        .set('Authorization', 'Bearer ' + token);
    const teacher = await get(a.profesorToken),
      student = await get(a.estudianteToken),
      foreign = await get(b.estudianteToken);
    expect([teacher.status, student.status, foreign.status]).toEqual([
      200, 200, 200,
    ]);
    expect(teacher.body).toMatchObject({
      materialsTotal: 27,
      syllabiTotal: 6,
      bySubject: [{ subjectId: a.subject.id, materials: 27, syllabi: 6 }],
      studentGroup: null,
    });
    expect(student.body).toMatchObject({
      materialsTotal: 27,
      syllabiTotal: 6,
      bySubject: [{ subjectId: a.subject.id, materials: 27, syllabi: 6 }],
      studentGroup: { groupId: a.group.id, subjects: [{ id: a.subject.id }] },
    });
    expect(foreign.body).toMatchObject({
      materialsTotal: 1,
      syllabiTotal: 1,
      bySubject: [{ subjectId: b.subject.id, materials: 1, syllabi: 1 }],
    });
    expect(JSON.stringify(student.body)).not.toContain(
      'Contenido que no se descarga',
    );
    await prisma.groupSubject.updateMany({
      where: { groupId: second.id, subjectId: a.subject.id },
      data: { isActive: false },
    });
    expect((await get(a.profesorToken)).body).toMatchObject({
      materialsTotal: 25,
      syllabiTotal: 5,
    });
    await prisma.studentGroup.updateMany({
      where: { studentId: a.estudiante.id },
      data: { status: 'WITHDRAWN', endedAt: new Date() },
    });
    expect((await get(a.estudianteToken)).body).toEqual({
      materialsTotal: 0,
      syllabiTotal: 0,
      bySubject: [],
      studentGroup: null,
    });
  });

  // ─── Syllabus ────────────────────────────────────────────────────────────

  describe('Syllabus', () => {
    it('P0 syllabus list and detail protect institutional references while secretary retains coherent history', async () => {
      const a = tenantA;
      const b = tenantB;
      const school = a.institution.id;
      const secretary = await prisma.user.create({
        data: {
          institutionId: school,
          nombres: 'Secretaria',
          apellidos: 'Temarios',
          email: `syllabus-secretary-${school}@test.edu`,
          password: HASHED_PASSWORD,
          role: 'SECRETARIA',
        },
      });
      const secretaryB = await prisma.user.create({
        data: {
          institutionId: b.institution.id,
          nombres: 'Secretaria',
          apellidos: 'Temarios B',
          email: `syllabus-secretary-${b.institution.id}@test.edu`,
          password: HASHED_PASSWORD,
          role: 'SECRETARIA',
        },
      });
      const secretaryToken = await loginUser(app!, secretary.email);
      const secretaryBToken = await loginUser(app!, secretaryB.email);
      const peer = await prisma.user.create({
        data: {
          institutionId: school,
          nombres: 'Autor',
          apellidos: 'Archivado',
          email: `syllabus-archived-${school}@test.edu`,
          password: HASHED_PASSWORD,
          role: 'PROFESOR',
          deletedAt: new Date(),
        },
      });
      const transferred = await prisma.user.create({
        data: {
          institutionId: school,
          nombres: 'Autor',
          apellidos: 'Trasladado',
          email: `syllabus-transferred-${school}@test.edu`,
          password: HASHED_PASSWORD,
          role: 'PROFESOR',
        },
      });
      const retired = await prisma.subject.create({
        data: {
          institutionId: school,
          nombre: 'Materia retirada',
          deletedAt: new Date(),
        },
      });
      const badGroup = await prisma.group.create({
        data: {
          institutionId: school,
          gradeId: b.grade.id,
          nombre: 'Grado ajeno',
        },
      });
      const base = {
        groupId: a.group.id,
        subjectId: a.subject.id,
        teacherId: a.profesor.id,
        status: 'ACTIVO' as const,
      };
      const active = await prisma.syllabus.create({
        data: { ...base, title: 'Publicado', content: 'Contenido válido' },
      });
      const draft = await prisma.syllabus.create({
        data: { ...base, title: 'Borrador propio', status: 'BORRADOR' },
      });
      const archived = await prisma.syllabus.create({
        data: { ...base, title: 'Histórico propio', status: 'ARCHIVADO' },
      });
      const peerActive = await prisma.syllabus.create({
        data: {
          ...base,
          teacherId: peer.id,
          title: 'Publicado por autor archivado',
        },
      });
      const peerDraft = await prisma.syllabus.create({
        data: {
          ...base,
          teacherId: peer.id,
          title: 'Borrador ajeno',
          status: 'BORRADOR',
        },
      });
      const historical = await prisma.syllabus.create({
        data: {
          ...base,
          subjectId: retired.id,
          teacherId: peer.id,
          title: 'Temario histórico retirado',
          status: 'ARCHIVADO',
        },
      });
      const invalid = await Promise.all([
        prisma.syllabus.create({
          data: {
            ...base,
            subjectId: b.subject.id,
            title: 'Materia ajena',
            content: 'No exponer materia ajena',
          },
        }),
        prisma.syllabus.create({
          data: {
            ...base,
            groupId: badGroup.id,
            title: 'Grado ajeno',
            content: 'No exponer grado ajeno',
          },
        }),
        prisma.syllabus.create({
          data: {
            ...base,
            teacherId: transferred.id,
            title: 'Autor trasladado',
            content: 'No exponer autor trasladado',
          },
        }),
      ]);
      await prisma.user.update({
        where: { id: transferred.id },
        data: { institutionId: b.institution.id },
      });
      const foreign = await prisma.syllabus.create({
        data: {
          groupId: b.group.id,
          subjectId: b.subject.id,
          teacherId: b.profesor.id,
          title: 'Temario de colegio B',
          status: 'ACTIVO',
        },
      });
      const api = (token: string, id?: number) =>
        request(app!.getHttpServer())
          .get(
            id === undefined
              ? '/materials/syllabi'
              : `/materials/syllabi/${id}`,
          )
          .set('Authorization', `Bearer ${token}`);
      const expected = [
        {
          token: secretaryToken,
          rows: [active, draft, archived, peerActive, peerDraft, historical],
        },
        { token: a.profesorToken, rows: [active, draft, archived, peerActive] },
        { token: a.estudianteToken, rows: [active, peerActive] },
        { token: secretaryBToken, rows: [foreign] },
        { token: b.estudianteToken, rows: [foreign] },
      ];
      for (const { token, rows } of expected) {
        const list = await api(token);
        expect(list.status).toBe(200);
        expect(
          list.body
            .map((row: { id: number }) => row.id)
            .sort((x: number, y: number) => x - y),
        ).toEqual(rows.map((row) => row.id).sort((x, y) => x - y));
        for (const row of rows) {
          const detail = await api(token, row.id);
          expect(detail.status).toBe(200);
          expect(detail.body).toMatchObject({
            id: row.id,
            title: row.title,
            status: row.status,
            content: row.content,
          });
        }
      }
      for (const row of [...invalid, foreign]) {
        const secretaryDetail = await api(secretaryToken, row.id);
        expect(secretaryDetail.status).toBe(403);
        expect(secretaryDetail.body).not.toHaveProperty('content');
        expect([403, 404]).toContain(
          (await api(a.profesorToken, row.id)).status,
        );
        expect((await api(a.estudianteToken, row.id)).status).toBe(404);
      }
      expect((await api(secretaryBToken, active.id)).status).toBe(403);
      expect((await api(a.profesorToken, peerDraft.id)).status).toBe(404);
      expect((await api(a.profesorToken, historical.id)).status).toBe(403);
      expect((await api(a.estudianteToken, draft.id)).status).toBe(404);
      expect((await api(a.estudianteToken, archived.id)).status).toBe(404);
      expect((await api(secretaryToken, 2147483647)).status).toBe(404);
      const overview = await request(app!.getHttpServer())
        .get('/materials/syllabi/student-overview')
        .set('Authorization', `Bearer ${a.estudianteToken}`);
      expect(overview.status).toBe(200);
      expect(
        overview.body.syllabi
          .map((row: { id: number }) => row.id)
          .sort((x: number, y: number) => x - y),
      ).toEqual([active.id, peerActive.id]);
      for (const row of [
        ...invalid,
        active,
        draft,
        archived,
        peerActive,
        peerDraft,
        historical,
        foreign,
      ]) {
        expect(
          await prisma.syllabus.findUnique({ where: { id: row.id } }),
        ).toEqual(row);
      }
    });

    it('P0 publication is explicit: student API, detail and dashboard expose only published current group subjects; notices follow publication', async () => {
      const a = tenantA;
      const group = await prisma.group.create({
        data: {
          institutionId: a.institution.id,
          gradeId: a.grade.id,
          nombre: 'Otro grupo del mismo grado',
        },
      });
      const otherSubject = await prisma.subject.create({
        data: { institutionId: a.institution.id, nombre: 'Materia retirada' },
      });
      const otherGroup = await prisma.syllabus.create({
        data: {
          groupId: group.id,
          subjectId: a.subject.id,
          teacherId: a.profesor.id,
          title: 'Otro grupo privado',
          status: 'ACTIVO',
        },
      });
      const retired = await prisma.syllabus.create({
        data: {
          groupId: a.group.id,
          subjectId: otherSubject.id,
          teacherId: a.profesor.id,
          title: 'Materia no vigente',
          status: 'ACTIVO',
        },
      });
      const archived = await prisma.syllabus.create({
        data: {
          groupId: a.group.id,
          subjectId: a.subject.id,
          teacherId: a.profesor.id,
          title: 'Versión archivada',
          status: 'ARCHIVADO',
        },
      });
      const foreign = await prisma.syllabus.create({
        data: {
          groupId: tenantB.group.id,
          subjectId: tenantB.subject.id,
          teacherId: tenantB.profesor.id,
          title: 'Otro colegio',
          status: 'ACTIVO',
        },
      });
      const offering = await prisma.academicOffering.create({
        data: {
          groupId: a.group.id,
          subjectId: a.subject.id,
          academicPeriodId: a.period.id,
          isActive: true,
        },
      });
      const auth = (token: string) => 'Bearer ' + token;
      const api = () => request(app!.getHttpServer());
      const post = (body: object) =>
        api()
          .post('/materials/syllabi')
          .set('Authorization', auth(a.profesorToken))
          .send(body);
      const list = () =>
        api()
          .get('/materials/syllabi')
          .set('Authorization', auth(a.estudianteToken));
      const detail = (id: number) =>
        api()
          .get('/materials/syllabi/' + id)
          .set('Authorization', auth(a.estudianteToken));
      const update = (id: number, body: object) =>
        api()
          .put('/materials/syllabi/' + id)
          .set('Authorization', auth(a.profesorToken))
          .send(body);
      const counts = () =>
        api()
          .get('/materials/dashboard-summary')
          .set('Authorization', auth(a.estudianteToken));
      const notifications = () =>
        prisma.notification.count({
          where: { userId: a.estudiante.id, type: 'MATERIAL' },
        });
      const initialNotices = await notifications();
      const draft = await post({
        groupId: a.group.id,
        subjectId: a.subject.id,
        title: 'Borrador interno',
        content: 'Respuesta privada',
        duration: '2 semanas',
      });
      expect(draft.status).toBe(201);
      const id = Number(draft.body.id);
      const beforeList = await list();
      const beforeDetails = await Promise.all(
        [id, otherGroup.id, retired.id, archived.id, foreign.id].map(detail),
      );
      const beforeCount = await counts();
      const afterDraftNotices = await notifications();
      const updatedDraft = await update(id, {
        title: 'Borrador corregido',
        content: '',
        duration: '',
      });
      expect(updatedDraft.status).toBe(200);
      const afterEditNotices = await notifications();
      const published = await Promise.all([
        update(id, { status: 'ACTIVO' }),
        update(id, { status: 'ACTIVO' }),
      ]);
      const afterList = await list();
      const afterDetail = await detail(id);
      const afterCount = await counts();
      const overview = await api()
        .get('/materials/syllabi/student-overview')
        .set('Authorization', auth(a.estudianteToken));
      expect(overview.status).toBe(200);
      expect(overview.body).toMatchObject({
        studentGroup: { groupId: a.group.id, subjects: [{ id: a.subject.id }] },
        syllabi: [
          {
            id,
            status: 'ACTIVO',
            subjectName: expect.any(String),
            groupName: expect.any(String),
          },
        ],
      });
      expect(overview.body.syllabi).toHaveLength(1);
      expect(
        (
          await api()
            .get('/materials/syllabi/student-overview')
            .set('Authorization', auth(a.profesorToken))
        ).status,
      ).toBe(403);
      const afterPublishNotices = await notifications();
      const remove = await api()
        .delete('/materials/syllabi/' + id)
        .set('Authorization', auth(a.profesorToken));
      const afterArchiveList = await list();
      const stored = await prisma.syllabus.findUnique({ where: { id } });
      const afterArchiveNotices = await notifications();

      // Aggregate diagnostics makes baseline failures visible together, not only the first.
      expect({
        beforeList: (beforeList.body as { id: number }[]).map((row) => row.id),
        beforeDetailStatus: beforeDetails.map((r) =>
          [403, 404].includes(r.status),
        ),
        beforeSummary: beforeCount.body.syllabiTotal,
        draftNotices: afterDraftNotices - initialNotices,
        editedDraftNotices: afterEditNotices - initialNotices,
        publishedStatuses: published.map((r) => r.status),
        afterList: (afterList.body as { id: number }[]).map((row) => row.id),
        detailStatus: afterDetail.status,
        afterSummary: afterCount.body.syllabiTotal,
        publishedNotices: afterPublishNotices - initialNotices,
        periodId: draft.body.academicPeriodId,
        offeringId: draft.body.academicOfferingId,
        archiveStatus: remove.status,
        archiveList: (afterArchiveList.body as { id: number }[]).map(
          (row) => row.id,
        ),
        archivedStored: stored?.status ?? null,
        archiveNotices: afterArchiveNotices - initialNotices,
      }).toEqual({
        beforeList: [],
        beforeDetailStatus: [true, true, true, true, true],
        beforeSummary: 0,
        draftNotices: 0,
        editedDraftNotices: 0,
        publishedStatuses: [200, 200],
        afterList: [id],
        detailStatus: 200,
        afterSummary: 1,
        publishedNotices: 1,
        periodId: a.period.id,
        offeringId: offering.id,
        archiveStatus: 200,
        archiveList: [],
        archivedStored: 'ARCHIVADO',
        archiveNotices: 1,
      });
      expect(afterDetail.body.content).toBe('');
      expect(afterDetail.body.duration).toBe('');
      expect(afterDetail.body.period).toBeTruthy();
      expect((await detail(id)).status).toBe(404);
      const teacherDetails = await api()
        .get('/materials/syllabi/' + id)
        .set('Authorization', auth(a.profesorToken));
      expect(teacherDetails.status).toBe(200);
      expect(teacherDetails.body.status).toBe('ARCHIVADO');
    });

    it('P0 period from a coherent historical offering is shown, unknown legacy stays unknown and published create notifies once', async () => {
      const a = tenantA;
      const oldPeriod = await prisma.academicPeriod.create({
        data: {
          institutionId: a.institution.id,
          nombre: 'Periodo anterior real',
          codigo: 'OLD-37',
          estado: 'CLOSED',
          fechaInicio: new Date('2025-01-01'),
          fechaFin: new Date('2025-12-31'),
        },
      });
      const oldOffering = await prisma.academicOffering.create({
        data: {
          groupId: a.group.id,
          subjectId: a.subject.id,
          academicPeriodId: oldPeriod.id,
          isActive: false,
        },
      });
      const old = await prisma.syllabus.create({
        data: {
          groupId: a.group.id,
          subjectId: a.subject.id,
          teacherId: a.profesor.id,
          academicOfferingId: oldOffering.id,
          title: 'Temario histórico',
          status: 'ACTIVO',
        },
      });
      const unknown = await prisma.syllabus.create({
        data: {
          groupId: a.group.id,
          subjectId: a.subject.id,
          teacherId: a.profesor.id,
          title: 'Sin procedencia',
          status: 'ACTIVO',
        },
      });
      const get = (id: number) =>
        request(app!.getHttpServer())
          .get('/materials/syllabi/' + id)
          .set('Authorization', 'Bearer ' + a.estudianteToken);
      expect((await get(old.id)).body).toMatchObject({
        id: old.id,
        period: oldPeriod.nombre,
        academicPeriodId: null,
      });
      expect((await get(unknown.id)).body).toMatchObject({
        id: unknown.id,
        period: null,
        academicPeriodId: null,
      });
      const count = () =>
        prisma.notification.count({
          where: { userId: a.estudiante.id, type: 'MATERIAL' },
        });
      const before = await count();
      const published = await request(app!.getHttpServer())
        .post('/materials/syllabi')
        .set('Authorization', 'Bearer ' + a.profesorToken)
        .send({
          groupId: a.group.id,
          subjectId: a.subject.id,
          title: 'Publicado directamente',
          status: 'ACTIVO',
          content: '## Objetivos\r\nActividad\tcon tabulación\u0000',
        });
      expect(published.status).toBe(201);
      expect(published.body).toMatchObject({
        academicPeriodId: a.period.id,
        status: 'ACTIVO',
      });
      expect(await count()).toBe(before + 1);
      expect((await get(published.body.id)).body.content).toBe(
        '## Objetivos\nActividad\tcon tabulación',
      );
      await prisma.groupSubject.updateMany({
        where: { groupId: a.group.id, subjectId: a.subject.id },
        data: { isActive: false },
      });
      expect((await get(published.body.id)).status).toBe(404);
      const overview = await request(app!.getHttpServer())
        .get('/materials/syllabi/student-overview')
        .set('Authorization', 'Bearer ' + a.estudianteToken);
      expect(overview.body.syllabi).toEqual([]);
      expect(
        await prisma.syllabus.findUnique({ where: { id: old.id } }),
      ).toBeTruthy();
    });

    it('PROFESOR puede crear un syllabus para su grupo → 201', async () => {
      const res = await request(app.getHttpServer())
        .post('/materials/syllabi')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        .send({
          subjectId: tenantA.subject.id,
          groupId: tenantA.group.id,
          title: 'Temario de Matemáticas',
          duration: '16 semanas',
          status: 'BORRADOR',
          content: 'Unidad 1: Álgebra',
        });

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('id');
      expect(res.body.title).toBe('Temario de Matemáticas');
      expect(res.body.subjectId).toBe(tenantA.subject.id);
      expect(res.body.groupId).toBe(tenantA.group.id);
      expect(res.body.teacherId).toBe(tenantA.profesor.id);
    });

    it('PROFESOR de otra institución no puede crear syllabus → 403', async () => {
      const res = await request(app.getHttpServer())
        .post('/materials/syllabi')
        .set('Authorization', `Bearer ${tenantB.profesorToken}`)
        .send({
          subjectId: tenantA.subject.id,
          groupId: tenantA.group.id,
          title: 'Intruso',
        });

      expect(res.status).toBe(403);
    });

    it('Crear syllabus con campos inválidos → 400', async () => {
      const res = await request(app.getHttpServer())
        .post('/materials/syllabi')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        .send({});

      expect(res.status).toBe(400);
    });

    it('Crear syllabus con title vacío → 400', async () => {
      const res = await request(app.getHttpServer())
        .post('/materials/syllabi')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        .send({
          subjectId: tenantA.subject.id,
          groupId: tenantA.group.id,
          title: '',
        });

      expect(res.status).toBe(400);
    });

    it('Listar syllabi del grupo → 200', async () => {
      // Crear un syllabus primero
      await request(app.getHttpServer())
        .post('/materials/syllabi')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        .send({
          subjectId: tenantA.subject.id,
          groupId: tenantA.group.id,
          title: 'Temario 1',
        });

      const res = await request(app.getHttpServer())
        .get('/materials/syllabi')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThanOrEqual(1);
      expect(res.body[0].title).toBe('Temario 1');
    });

    it('ESTUDIANTE puede listar syllabi de su grupo → 200', async () => {
      await request(app.getHttpServer())
        .post('/materials/syllabi')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        .send({
          subjectId: tenantA.subject.id,
          groupId: tenantA.group.id,
          title: 'Temario visible al alumno',
          status: 'ACTIVO',
        });

      const res = await request(app.getHttpServer())
        .get('/materials/syllabi')
        .set('Authorization', `Bearer ${tenantA.estudianteToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThanOrEqual(1);
    });

    it('ESTUDIANTE de otra institución no ve syllabi ajenos → 200 con lista vacía', async () => {
      await request(app.getHttpServer())
        .post('/materials/syllabi')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        .send({
          subjectId: tenantA.subject.id,
          groupId: tenantA.group.id,
          title: 'Temario exclusivo A',
          status: 'ACTIVO',
        });

      const res = await request(app.getHttpServer())
        .get('/materials/syllabi')
        .set('Authorization', `Bearer ${tenantB.estudianteToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      // Estudiante B solo ve syllabi de sus propios grupos
      const titlesFromA = (res.body as { title: string }[]).filter(
        (s) => s.title === 'Temario exclusivo A',
      );
      expect(titlesFromA).toHaveLength(0);
    });
  });

  // ─── Study Materials ─────────────────────────────────────────────────────

  describe('Study Materials', () => {
    it('P0 materiales: list, detail, file and counters reject incoherent tenant references', async () => {
      const a = tenantA;
      const b = tenantB;
      const secretary = await prisma.user.create({
        data: {
          institutionId: a.institution.id,
          nombres: 'Secretaría',
          apellidos: 'Prueba',
          email: `material-secretary-${a.institution.id}@test.edu`,
          password: HASHED_PASSWORD,
          role: 'SECRETARIA',
        },
      });
      const secretaryToken = await loginUser(app!, secretary.email);
      const archivedTeacher = await prisma.user.create({
        data: {
          institutionId: a.institution.id,
          nombres: 'Autor',
          apellidos: 'Archivado',
          email: `material-archived-${a.institution.id}@test.edu`,
          password: HASHED_PASSWORD,
          role: 'PROFESOR',
          deletedAt: new Date(),
        },
      });
      const transferredTeacher = await prisma.user.create({
        data: {
          institutionId: a.institution.id,
          nombres: 'Autor',
          apellidos: 'Trasladado',
          email: `material-transferred-${a.institution.id}@test.edu`,
          password: HASHED_PASSWORD,
          role: 'PROFESOR',
        },
      });
      const retiredSubject = await prisma.subject.create({
        data: {
          institutionId: a.institution.id,
          nombre: 'Materia retirada',
          deletedAt: new Date(),
        },
      });
      const wrongGrade = await prisma.group.create({
        data: {
          institutionId: a.institution.id,
          gradeId: b.grade.id,
          nombre: 'Grado ajeno',
        },
      });
      const sameGrade = await prisma.group.create({
        data: {
          institutionId: a.institution.id,
          gradeId: a.grade.id,
          nombre: 'Mismo grado',
        },
      });
      await prisma.groupSubject.create({
        data: { groupId: sameGrade.id, subjectId: a.subject.id },
      });
      await prisma.teacherAssignment.create({
        data: {
          groupId: sameGrade.id,
          subjectId: a.subject.id,
          teacherId: a.profesor.id,
        },
      });
      const root = path.join(process.cwd(), 'uploads', 'study-materials');
      await fs.mkdir(root, { recursive: true });
      const dir = await fs.mkdtemp(path.join(root, 'rec68-fixture-'));
      const bytes = Buffer.from('%PDF-1.7 contenido sintético');
      const diskPath = path.join(dir, 'fixture.pdf');
      const filePath = path
        .relative(path.join(process.cwd(), 'uploads'), diskPath)
        .replaceAll('\\', '/');
      try {
        await fs.writeFile(diskPath, bytes);
        const base = {
          groupId: a.group.id,
          subjectId: a.subject.id,
          teacherId: a.profesor.id,
          type: 'PDF' as const,
          filePath,
          title: 'Material de prueba',
          visibility: 'GROUP' as const,
        };
        const own = await prisma.studyMaterial.create({ data: base });
        const archived = await prisma.studyMaterial.create({
          data: {
            ...base,
            teacherId: archivedTeacher.id,
            title: 'Autor archivado del mismo colegio',
          },
        });
        const grade = await prisma.studyMaterial.create({
          data: {
            ...base,
            groupId: sameGrade.id,
            visibility: 'GRADE',
            title: 'Grado compartido',
          },
        });
        const privateGroup = await prisma.studyMaterial.create({
          data: { ...base, groupId: sameGrade.id, title: 'Solo otro grupo' },
        });
        // Existing DB trigger rejects a cross-school author at insert/update.
        // A later teacher transfer can still invalidate an existing reference.
        await expect(
          prisma.studyMaterial.create({
            data: {
              ...base,
              teacherId: b.profesor.id,
              title: 'Autor ajeno directo',
            },
          }),
        ).rejects.toThrow('Tenant violation');
        const transferred = await prisma.studyMaterial.create({
          data: {
            ...base,
            teacherId: transferredTeacher.id,
            title: 'Autor ajeno',
          },
        });
        await prisma.user.update({
          where: { id: transferredTeacher.id },
          data: { institutionId: b.institution.id },
        });
        // The existing trigger does not validate subject/grade provenance.
        const inconsistent = await prisma.studyMaterial.createManyAndReturn({
          data: [
            { ...base, subjectId: b.subject.id, title: 'Materia ajena' },
            { ...base, groupId: wrongGrade.id, title: 'Grado ajeno' },
            {
              ...base,
              subjectId: retiredSubject.id,
              title: 'Materia retirada',
            },
          ],
        });
        inconsistent.push(transferred);
        const softDeleted = await prisma.studyMaterial.create({
          data: { ...base, deletedAt: new Date(), title: 'Material retirado' },
        });
        const other = await prisma.studyMaterial.create({
          data: {
            ...base,
            groupId: b.group.id,
            subjectId: b.subject.id,
            teacherId: b.profesor.id,
          },
        });
        const get = (token: string, url: string) =>
          request(app!.getHttpServer())
            .get(url)
            .set('Authorization', 'Bearer ' + token);
        const post = (token: string, url: string) =>
          request(app!.getHttpServer())
            .post(url)
            .set('Authorization', 'Bearer ' + token);
        const list = (token: string, query = '') =>
          get(token, '/materials/study' + query);
        const ids = (r: { body: { data: { id: number }[] } }) =>
          r.body.data.map((m) => m.id).sort((x, y) => x - y);
        // Verify count filters before pagination and exact visibility, no later
        // response filtering which could leave mismatched totals/pages.
        const studentList = await list(a.estudianteToken);
        const secretaryList = await list(secretaryToken);
        const teacherList = await list(a.profesorToken);
        expect([
          studentList.status,
          secretaryList.status,
          teacherList.status,
        ]).toEqual([200, 200, 200]);
        expect(ids(studentList)).toEqual([own.id, archived.id, grade.id]);
        expect(studentList.body.meta.total).toBe(3);
        expect(ids(secretaryList)).toEqual([
          own.id,
          archived.id,
          grade.id,
          privateGroup.id,
        ]);
        expect(secretaryList.body.meta.total).toBe(4);
        expect(ids(teacherList)).toEqual([
          own.id,
          archived.id,
          grade.id,
          privateGroup.id,
        ]);
        const page = await list(a.estudianteToken, '?limit=1&page=2');
        expect(page.body.meta.total).toBe(3);
        expect(ids(page)).toEqual([archived.id]);
        expect(
          (await list(secretaryToken, '?q=Autor%20ajeno')).body.meta.total,
        ).toBe(0);
        expect(
          (await get(a.estudianteToken, '/materials/dashboard-summary')).body
            .materialsTotal,
        ).toBe(3);
        expect(ids(await list(b.estudianteToken))).toEqual([other.id]);

        for (const invalid of inconsistent) {
          for (const token of [
            secretaryToken,
            a.estudianteToken,
            a.profesorToken,
          ]) {
            const url = `/materials/study/${invalid.id}`;
            const responses = [
              await get(token, url),
              await get(token, url + '/file'),
              await post(token, url + '/view'),
              await post(token, url + '/download'),
            ];
            expect(responses.map((r) => r.status)).toEqual([
              403, 403, 403, 403,
            ]);
          }
          expect(
            await prisma.studyMaterial.findUnique({
              where: { id: invalid.id },
            }),
          ).toEqual(invalid);
        }
        expect(
          (await get(secretaryToken, `/materials/study/${softDeleted.id}`))
            .status,
        ).toBe(404);
        expect(
          (await get(a.estudianteToken, `/materials/study/${privateGroup.id}`))
            .status,
        ).toBe(403);
        expect(
          (await get(a.estudianteToken, `/materials/study/${other.id}`)).status,
        ).toBe(403);
        expect(
          (await get(a.estudianteToken, `/materials/study/${archived.id}`))
            .status,
        ).toBe(200);
        const visible = await get(
          a.estudianteToken,
          `/materials/study/${grade.id}/file`,
        );
        expect(visible.status).toBe(200);
        expect(visible.body).toEqual(bytes);
        expect(
          (await post(a.estudianteToken, `/materials/study/${own.id}/view`))
            .body.views,
        ).toBe(1);
        expect(
          (await post(a.estudianteToken, `/materials/study/${own.id}/download`))
            .body.downloads,
        ).toBe(1);
        expect(await fs.readFile(diskPath)).toEqual(bytes);
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    });

    it('P0 materiales: el autor trasladado no puede editar ni eliminar en su colegio anterior', async () => {
      const material = await prisma.studyMaterial.create({
        data: {
          teacherId: tenantA.profesor.id,
          groupId: tenantA.group.id,
          subjectId: tenantA.subject.id,
          title: 'Material del colegio anterior',
        },
      });
      await prisma.user.update({
        where: { id: tenantA.profesor.id },
        data: { institutionId: tenantB.institution.id },
      });
      const token = await loginUser(app!, tenantA.profesor.email);
      const auth = `Bearer ${token}`;
      const edited = await request(app!.getHttpServer())
        .put(`/materials/study/${material.id}`)
        .set('Authorization', auth)
        .send({ title: 'Cambio no autorizado' });
      const deleted = await request(app!.getHttpServer())
        .delete(`/materials/study/${material.id}`)
        .set('Authorization', auth);
      expect(edited.status).toBe(403);
      expect(deleted.status).toBe(403);
      const current = await prisma.studyMaterial.findUniqueOrThrow({
        where: { id: material.id },
      });
      expect(current.title).toBe(material.title);
      expect(current.deletedAt).toBeNull();
    });

    it('P0 stale curriculum: docente no consulta ni crea material o temario con vínculo retirado', async () => {
      const f = tenantA;
      await prisma.groupSubject.upsert({
        where: {
          groupId_subjectId: { groupId: f.group.id, subjectId: f.subject.id },
        },
        update: { isActive: false },
        create: {
          groupId: f.group.id,
          subjectId: f.subject.id,
          isActive: false,
        },
      });
      const material = await prisma.studyMaterial.create({
        data: {
          teacherId: f.profesor.id,
          groupId: f.group.id,
          subjectId: f.subject.id,
          title: 'Material histórico',
        },
      });
      const syllabus = await prisma.syllabus.create({
        data: {
          teacherId: f.profesor.id,
          groupId: f.group.id,
          subjectId: f.subject.id,
          title: 'Temario histórico',
        },
      });
      const auth = `Bearer ${f.profesorToken}`;
      const direct = await request(app!.getHttpServer())
        .get(`/materials/study/${material.id}`)
        .set('Authorization', auth);
      const list = await request(app!.getHttpServer())
        .get('/materials/study')
        .set('Authorization', auth);
      const post = await request(app!.getHttpServer())
        .post('/materials/study')
        .set('Authorization', auth)
        .send({
          title: 'Intento nuevo',
          groupId: f.group.id,
          subjectId: f.subject.id,
          type: 'LINK',
          resourceUrl: 'https://example.com/material',
          visibility: 'GROUP',
        });
      const temario = await request(app!.getHttpServer())
        .get(`/materials/syllabi/${syllabus.id}`)
        .set('Authorization', auth);
      const newSyllabus = await request(app!.getHttpServer())
        .post('/materials/syllabi')
        .set('Authorization', auth)
        .send({
          groupId: f.group.id,
          subjectId: f.subject.id,
          title: 'Intento nuevo',
        });
      const deleted = await request(app!.getHttpServer())
        .delete(`/materials/syllabi/${syllabus.id}`)
        .set('Authorization', auth);
      const syllabusList = await request(app!.getHttpServer())
        .get('/materials/syllabi')
        .set('Authorization', auth);
      expect([
        direct.status,
        post.status,
        temario.status,
        newSyllabus.status,
        deleted.status,
      ]).toEqual([403, 403, 403, 403, 403]);
      expect(syllabusList.status).toBe(200);
      expect(syllabusList.body).toEqual([]);
      expect(
        await prisma.syllabus.findUnique({ where: { id: syllabus.id } }),
      ).toEqual(syllabus);
      expect(list.status).toBe(200);
      expect(list.body.data).toEqual([]);
      expect(
        await prisma.studyMaterial.findUnique({ where: { id: material.id } }),
      ).toEqual(material);
    });

    it('P0 materiales: el docente no recibe combinaciones grupo/materia no asignadas ni temarios ajenos a ellas', async () => {
      const group2 = await prisma.group.create({
        data: {
          institutionId: tenantA.institution.id,
          gradeId: tenantA.grade.id,
          nombre: 'Grupo B interno',
        },
      });
      const subject2 = await prisma.subject.create({
        data: { institutionId: tenantA.institution.id, nombre: 'Otra materia' },
      });
      await prisma.groupSubject.create({
        data: { groupId: group2.id, subjectId: subject2.id },
      });
      await prisma.teacherAssignment.create({
        data: {
          teacherId: tenantA.profesor.id,
          groupId: group2.id,
          subjectId: subject2.id,
        },
      });
      const allowed = await prisma.studyMaterial.create({
        data: {
          teacherId: tenantA.profesor.id,
          groupId: tenantA.group.id,
          subjectId: tenantA.subject.id,
          title: 'Par permitido',
        },
      });
      const forbidden = await prisma.studyMaterial.create({
        data: {
          teacherId: tenantA.profesor.id,
          groupId: tenantA.group.id,
          subjectId: subject2.id,
          title: 'Par no asignado',
        },
      });
      const syllabus = await prisma.syllabus.create({
        data: {
          teacherId: tenantA.profesor.id,
          groupId: tenantA.group.id,
          subjectId: subject2.id,
          title: 'Temario no asignado',
        },
      });
      const auth = `Bearer ${tenantA.profesorToken}`;
      const list = await request(app!.getHttpServer())
        .get('/materials/study')
        .set('Authorization', auth);
      expect(list.status).toBe(200);
      expect(list.body.data.map((x: { id: number }) => x.id)).toEqual([
        allowed.id,
      ]);
      const detail = await request(app!.getHttpServer())
        .get(`/materials/study/${forbidden.id}`)
        .set('Authorization', auth);
      expect(detail.status).toBe(403);
      const syllabi = await request(app!.getHttpServer())
        .get('/materials/syllabi')
        .set('Authorization', auth);
      expect(syllabi.body.map((x: { id: number }) => x.id)).not.toContain(
        syllabus.id,
      );
    });

    it('P0 materiales: matrícula histórica no autoriza lectura después de retirar o trasladar', async () => {
      const oldMaterial = await prisma.studyMaterial.create({
        data: {
          teacherId: tenantA.profesor.id,
          groupId: tenantA.group.id,
          subjectId: tenantA.subject.id,
          title: 'Material anterior',
          visibility: 'GROUP',
        },
      });
      await prisma.studentGroup.updateMany({
        where: { studentId: tenantA.estudiante.id },
        data: { status: 'WITHDRAWN', endedAt: new Date() },
      });
      const auth = `Bearer ${tenantA.estudianteToken}`;
      const list = await request(app!.getHttpServer())
        .get('/materials/study')
        .set('Authorization', auth);
      expect(list.status).toBe(403);
      expect(
        (
          await request(app!.getHttpServer())
            .get(`/materials/study/${oldMaterial.id}`)
            .set('Authorization', auth)
        ).status,
      ).toBe(403);
      const newGroup = await prisma.group.create({
        data: {
          institutionId: tenantA.institution.id,
          gradeId: tenantA.grade.id,
          nombre: 'Grupo actual',
        },
      });
      await prisma.studentGroup.create({
        data: {
          studentId: tenantA.estudiante.id,
          groupId: newGroup.id,
          academicPeriodId: tenantA.period.id,
        },
      });
      const current = await prisma.studyMaterial.create({
        data: {
          teacherId: tenantA.profesor.id,
          groupId: newGroup.id,
          subjectId: tenantA.subject.id,
          title: 'Material actual',
        },
      });
      const gradeWide = await prisma.studyMaterial.create({
        data: {
          teacherId: tenantA.profesor.id,
          groupId: tenantA.group.id,
          subjectId: tenantA.subject.id,
          title: 'Grado visible',
          visibility: 'GRADE',
        },
      });
      const after = await request(app!.getHttpServer())
        .get('/materials/study')
        .set('Authorization', auth);
      expect(after.status).toBe(200);
      expect(after.body.data.map((x: { id: number }) => x.id)).toEqual([
        gradeWide.id,
        current.id,
      ]);
    });

    it('P0 stale curriculum: matrícula ACTIVE en período cerrado no concede material ni recibe avisos', async () => {
      const f = tenantA;
      const original = await prisma.studyMaterial.create({
        data: {
          teacherId: f.profesor.id,
          groupId: f.group.id,
          subjectId: f.subject.id,
          title: 'Material anterior',
          visibility: 'GROUP',
        },
      });
      await prisma.academicPeriod.update({
        where: { id: f.period.id },
        data: { estado: 'CLOSED' },
      });
      const next = await prisma.academicPeriod.create({
        data: {
          institutionId: f.institution.id,
          nombre: 'Período actual',
          codigo: 'P-NUEVO',
          estado: 'ACTIVE',
          fechaInicio: new Date('2027-01-01'),
          fechaFin: new Date('2027-12-31'),
        },
      });
      const auth = `Bearer ${f.estudianteToken}`;
      expect(
        (
          await request(app!.getHttpServer())
            .get('/materials/study')
            .set('Authorization', auth)
        ).status,
      ).toBe(403);
      expect(
        (
          await request(app!.getHttpServer())
            .get(`/materials/study/${original.id}`)
            .set('Authorization', auth)
        ).status,
      ).toBe(403);
      const newGroup = await prisma.group.create({
        data: {
          institutionId: f.institution.id,
          gradeId: f.grade.id,
          nombre: 'Actual',
        },
      });
      await prisma.groupSubject.create({
        data: {
          groupId: newGroup.id,
          subjectId: f.subject.id,
          academicPeriodId: next.id,
        },
      });
      await prisma.teacherAssignment.create({
        data: {
          teacherId: f.profesor.id,
          groupId: newGroup.id,
          subjectId: f.subject.id,
        },
      });
      await prisma.studentGroup.create({
        data: {
          studentId: f.estudiante.id,
          groupId: newGroup.id,
          academicPeriodId: next.id,
        },
      });
      const teacherAuth = `Bearer ${f.profesorToken}`;
      const create = (groupId: number, title: string) =>
        request(app!.getHttpServer())
          .post('/materials/study')
          .set('Authorization', teacherAuth)
          .send({
            groupId,
            subjectId: f.subject.id,
            title,
            type: 'LINK',
            visibility: 'GROUP',
            resourceUrl: 'https://example.com/qa',
          });
      expect(
        (await create(f.group.id, 'No notificar matrícula cerrada')).status,
      ).toBe(201);
      const current = await create(newGroup.id, 'Material actual notificado');
      expect(current.status).toBe(201);
      const list = await request(app!.getHttpServer())
        .get('/materials/study')
        .set('Authorization', auth);
      expect(list.status).toBe(200);
      expect(list.body.data.map((row: { id: number }) => row.id)).toEqual([
        current.body.id,
      ]);
      const notices = await prisma.notification.findMany({
        where: { userId: f.estudiante.id, type: 'MATERIAL' },
      });
      expect(
        notices.some((n) => n.body.includes('No notificar matrícula cerrada')),
      ).toBe(false);
      expect(
        notices.some((n) => n.body.includes('Material actual notificado')),
      ).toBe(true);
    });

    it('P0 materiales: filtros y total se aplican antes de paginar, incluidas búsquedas antiguas y autor', async () => {
      const other = await prisma.user.create({
        data: {
          institutionId: tenantA.institution.id,
          nombres: 'Otro',
          apellidos: 'Docente',
          email: `otro-${Date.now()}@test.edu`,
          role: 'PROFESOR',
          password: HASHED_PASSWORD,
        },
      });
      const common = {
        groupId: tenantA.group.id,
        subjectId: tenantA.subject.id,
      };
      await prisma.studyMaterial.createMany({
        data: Array.from({ length: 30 }, (_, i) => ({
          ...common,
          teacherId: tenantA.profesor.id,
          title: `Guia ${String(i).padStart(2, '0')}`,
          type: i % 2 ? ('PDF' as const) : ('LINK' as const),
          visibility: 'GROUP' as const,
        })),
      });
      await prisma.studyMaterial.createMany({
        data: Array.from({ length: 25 }, (_, i) => ({
          ...common,
          teacherId: other.id,
          title: `Compartido ${i}`,
        })),
      });
      await prisma.studyMaterial.create({
        data: {
          groupId: tenantB.group.id,
          subjectId: tenantB.subject.id,
          teacherId: tenantB.profesor.id,
          title: 'Guia 00 ajena',
        },
      });
      const teacher = `Bearer ${tenantA.profesorToken}`;
      const student = `Bearer ${tenantA.estudianteToken}`;
      const page = await request(app!.getHttpServer())
        .get('/materials/study?mine=true&page=3&limit=12')
        .set('Authorization', teacher);
      expect(page.status).toBe(200);
      expect(page.body.meta).toMatchObject({
        total: 30,
        page: 3,
        limit: 12,
        totalPages: 3,
      });
      expect(page.body.data.map((x: { title: string }) => x.title)).toEqual([
        'Guia 05',
        'Guia 04',
        'Guia 03',
        'Guia 02',
        'Guia 01',
        'Guia 00',
      ]);
      const search = await request(app!.getHttpServer())
        .get('/materials/study?mine=true&q=guia%2000&type=LINK&limit=12')
        .set('Authorization', teacher);
      expect(search.body.meta.total).toBe(1);
      expect(search.body.data[0]).toMatchObject({
        title: 'Guia 00',
        subject: { id: tenantA.subject.id },
        group: { id: tenantA.group.id },
      });
      const byStudent = await request(app!.getHttpServer())
        .get('/materials/study?q=guia%2000&limit=12')
        .set('Authorization', student);
      expect(byStudent.body.meta.total).toBe(1);
      expect(byStudent.body.data[0].title).toBe('Guia 00');
      const literal = await request(app!.getHttpServer())
        .get('/materials/study?q=%25')
        .set('Authorization', student);
      expect(literal.body.meta.total).toBe(0);
      const invalid = await request(app!.getHttpServer())
        .get('/materials/study?page=-1&limit=500')
        .set('Authorization', teacher);
      expect(invalid.status).toBe(400);
    });

    it('PROFESOR puede crear un material de estudio → 201', async () => {
      const res = await request(app.getHttpServer())
        .post('/materials/study')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        .send({
          subjectId: tenantA.subject.id,
          groupId: tenantA.group.id,
          title: 'Guía de ejercicios',
          description: 'Ejercicios para practicar',
          type: 'LINK',
          resourceUrl: 'https://example.com/guia',
          visibility: 'GROUP',
        });

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('id');
      expect(res.body.title).toBe('Guía de ejercicios');
      expect(res.body.teacherId).toBe(tenantA.profesor.id);
      expect(res.body.groupId).toBe(tenantA.group.id);
      expect(res.body.subjectId).toBe(tenantA.subject.id);
    });

    it('PROFESOR de otra institución no puede crear material → 403', async () => {
      const res = await request(app.getHttpServer())
        .post('/materials/study')
        .set('Authorization', `Bearer ${tenantB.profesorToken}`)
        .send({
          subjectId: tenantA.subject.id,
          groupId: tenantA.group.id,
          title: 'Material intruso',
          type: 'LINK',
          visibility: 'GROUP',
        });

      expect(res.status).toBe(403);
    });

    it('Crear material con campos inválidos → 400', async () => {
      const res = await request(app.getHttpServer())
        .post('/materials/study')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        .send({});

      expect(res.status).toBe(400);
    });

    it('ESTUDIANTE puede listar materiales de su grupo → 200', async () => {
      // Crear material primero
      await request(app.getHttpServer())
        .post('/materials/study')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        .send({
          subjectId: tenantA.subject.id,
          groupId: tenantA.group.id,
          title: 'Material para alumnos',
          type: 'LINK',
          resourceUrl: 'https://example.com/material',
          visibility: 'GROUP',
        });

      const res = await request(app.getHttpServer())
        .get('/materials/study')
        .set('Authorization', `Bearer ${tenantA.estudianteToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('data');
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);
      expect(res.body.data[0].title).toBe('Material para alumnos');
    });

    it('ESTUDIANTE de otra institución no ve materiales ajenos → 200 con data vacía', async () => {
      await request(app.getHttpServer())
        .post('/materials/study')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        .send({
          subjectId: tenantA.subject.id,
          groupId: tenantA.group.id,
          title: 'Material exclusivo A',
          type: 'LINK',
          resourceUrl: 'https://example.com/exclusivo',
          visibility: 'GROUP',
        });

      const res = await request(app.getHttpServer())
        .get('/materials/study')
        .set('Authorization', `Bearer ${tenantB.estudianteToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('data');
      // Estudiante B solo ve materiales de sus propios grupos
      const titlesFromA = (res.body.data as { title: string }[]).filter(
        (m) => m.title === 'Material exclusivo A',
      );
      expect(titlesFromA).toHaveLength(0);
    });

    it('ESTUDIANTE de otra institución no puede ver material individual → 403', async () => {
      const createRes = await request(app.getHttpServer())
        .post('/materials/study')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        .send({
          subjectId: tenantA.subject.id,
          groupId: tenantA.group.id,
          title: 'Material privado',
          type: 'LINK',
          resourceUrl: 'https://example.com/privado',
          visibility: 'GROUP',
        });

      const materialId = createRes.body.id;

      const res = await request(app.getHttpServer())
        .get(`/materials/study/${materialId}`)
        .set('Authorization', `Bearer ${tenantB.estudianteToken}`);

      expect(res.status).toBe(403);
    });
  });

  // ─── Sin token → 401 ────────────────────────────────────────────────────

  describe('Sin token en rutas protegidas → 401', () => {
    it('POST /materials/syllabi sin token → 401', async () => {
      const res = await request(app.getHttpServer())
        .post('/materials/syllabi')
        .send({
          subjectId: 1,
          groupId: 1,
          title: 'Intruso',
        });

      expect(res.status).toBe(401);
    });

    it('GET /materials/study sin token → 401', async () => {
      const res = await request(app.getHttpServer()).get('/materials/study');

      expect(res.status).toBe(401);
    });
  });
});
