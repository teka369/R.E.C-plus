import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';
import * as bcrypt from 'bcryptjs';

const TEST_PASSWORD = 'Test1234!';
const HASHED_PASSWORD = bcrypt.hashSync(TEST_PASSWORD, 10);

type TenantSeed = {
  institution: { id: number; slug: string };
  secretaria: { id: number; email: string; publicId: string };
  profesor: { id: number; email: string; publicId: string };
  estudiante: { id: number; email: string; publicId: string };
  grade: { id: number; nombre: string };
  group: { id: number; nombre: string };
  subject: { id: number; nombre: string };
  period: { id: number };
  material: { id: number; title: string };
  recoveryRequest: { id: number };
  secretariaToken: string;
  profesorToken: string;
  estudianteToken: string;
};

async function seedTenant(
  app: INestApplication<App>,
  label: string,
): Promise<TenantSeed> {
  const institution = await prisma.institution.create({
    data: {
      nombre: `Colegio ${label}`,
      slug: `colegio-${label.toLowerCase()}-${Date.now()}`,
    },
  });

  const secretaria = await prisma.user.create({
    data: {
      institutionId: institution.id,
      nombres: 'Sec',
      apellidos: label,
      email: `sec.${label.toLowerCase()}.${Date.now()}@test.edu`,
      password: HASHED_PASSWORD,
      role: 'SECRETARIA',
    },
  });

  const profesor = await prisma.user.create({
    data: {
      institutionId: institution.id,
      nombres: 'Doc',
      apellidos: label,
      email: `doc.${label.toLowerCase()}.${Date.now()}@test.edu`,
      password: HASHED_PASSWORD,
      role: 'PROFESOR',
    },
  });

  const estudiante = await prisma.user.create({
    data: {
      institutionId: institution.id,
      nombres: 'Est',
      apellidos: label,
      email: `est.${label.toLowerCase()}.${Date.now()}@test.edu`,
      password: HASHED_PASSWORD,
      role: 'ESTUDIANTE',
    },
  });

  const grade = await prisma.grade.create({
    data: { institutionId: institution.id, nombre: `Grado-${label}` },
  });

  const group = await prisma.group.create({
    data: {
      institutionId: institution.id,
      nombre: `Grupo-${label}`,
      gradeId: grade.id,
    },
  });

  const subject = await prisma.subject.create({
    data: { institutionId: institution.id, nombre: `Mate-${label}` },
  });

  const period = await prisma.academicPeriod.create({
    data: {
      institutionId: institution.id,
      nombre: `2026-${label}`,
      codigo: `26-${label}`,
      tipo: 'TERM',
      estado: 'ACTIVE',
      fechaInicio: new Date('2026-01-01'),
      fechaFin: new Date('2026-12-31'),
    },
  });

  await prisma.teacherAssignment.create({
    data: { teacherId: profesor.id, groupId: group.id, subjectId: subject.id },
  });

  await prisma.studentGroup.create({
    data: {
      studentId: estudiante.id,
      groupId: group.id,
      academicPeriodId: period.id,
    },
  });

  await prisma.academicOffering.create({
    data: {
      groupId: group.id,
      subjectId: subject.id,
      academicPeriodId: period.id,
    },
  });

  const material = await prisma.studyMaterial.create({
    data: {
      subjectId: subject.id,
      groupId: group.id,
      teacherId: profesor.id,
      title: `Material ${label}`,
      type: 'PDF',
    },
  });

  const recoveryRequest = await prisma.recoveryRequest.create({
    data: {
      studentId: estudiante.id,
      teacherId: profesor.id,
      groupId: group.id,
      subjectId: subject.id,
      reason: `Refuerzo ${label}`,
      type: 'RECOVERY',
    },
  });

  const loginRes = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ email: secretaria.email, password: TEST_PASSWORD });
  expect(loginRes.status).toBe(201);
  const secretariaToken = loginRes.body.access_token;

  const loginProf = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ email: profesor.email, password: TEST_PASSWORD });
  expect(loginProf.status).toBe(201);
  const profesorToken = loginProf.body.access_token;

  const loginEst = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ email: estudiante.email, password: TEST_PASSWORD });
  expect(loginEst.status).toBe(201);
  const estudianteToken = loginEst.body.access_token;

  return {
    institution,
    secretaria,
    profesor,
    estudiante,
    grade,
    group,
    subject,
    period,
    material,
    recoveryRequest,
    secretariaToken,
    profesorToken,
    estudianteToken,
  };
}

// Añadir tokens al tipo
describe('Aislamiento multi-tenant: Tenant A NO accede a datos de Tenant B', () => {
  let app: INestApplication<App> | undefined;
  let tenantA: TenantSeed;
  let tenantB: TenantSeed;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({ forceCloseConnections: true });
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
    tenantA = await seedTenant(app, 'A');
    tenantB = await seedTenant(app, 'B');
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('Matrícula vigente en horarios, seguimiento y rendimiento', () => {
    async function moveWithHistory() {
      const old = tenantA.group;
      const currentGroup = await prisma.group.create({
        data: {
          institutionId: tenantA.institution.id,
          gradeId: tenantA.grade.id,
          nombre: 'Grupo actual',
          directorId: tenantA.profesor.id,
        },
      });
      const currentPeriod = await prisma.academicPeriod.create({
        data: {
          institutionId: tenantA.institution.id,
          nombre: 'Nuevo',
          codigo: 'nuevo',
          estado: 'DRAFT',
          fechaInicio: new Date('2026-01-01'),
          fechaFin: new Date('2026-12-31'),
        },
      });
      await prisma.academicPeriod.update({
        where: { id: tenantA.period.id },
        data: { estado: 'CLOSED' },
      });
      await prisma.academicPeriod.update({
        where: { id: currentPeriod.id },
        data: { estado: 'ACTIVE' },
      });
      // Legacy row remains ACTIVE in a closed period; it must not grant access.
      await prisma.studentGroup.create({
        data: {
          studentId: tenantA.estudiante.id,
          groupId: currentGroup.id,
          academicPeriodId: currentPeriod.id,
        },
      });
      await prisma.teacherAssignment.create({
        data: {
          teacherId: tenantA.profesor.id,
          groupId: currentGroup.id,
          subjectId: tenantA.subject.id,
        },
      });
      await prisma.group.update({
        where: { id: old.id },
        data: { directorId: tenantA.profesor.id },
      });
      return { old, currentGroup, currentPeriod };
    }
    it('niega horarios de la matrícula histórica, permite el grupo actual y no notifica al exalumno', async () => {
      const f = await moveWithHistory();
      const get = (gid: number) =>
        request(app.getHttpServer())
          .get(`/schedule/groups/${gid}/entries`)
          .set('Authorization', `Bearer ${tenantA.estudianteToken}`);
      expect((await get(f.old.id)).status).toBe(403);
      expect((await get(f.currentGroup.id)).status).toBe(200);
      const post = (gid: number) =>
        request(app.getHttpServer())
          .post(`/schedule/groups/${gid}/entries`)
          .set('Authorization', `Bearer ${tenantA.profesorToken}`)
          .send({
            dayOfWeek: 1,
            startMinutes: 480,
            endMinutes: 540,
            title: 'Clase sintética',
          });
      const before = await prisma.notification.count({
        where: { userId: tenantA.estudiante.id, type: 'SCHEDULE' },
      });
      expect((await post(f.old.id)).status).toBe(201);
      expect(
        await prisma.notification.count({
          where: { userId: tenantA.estudiante.id, type: 'SCHEDULE' },
        }),
      ).toBe(before);
      expect((await post(f.currentGroup.id)).status).toBe(201);
      expect(
        await prisma.notification.count({
          where: { userId: tenantA.estudiante.id, type: 'SCHEDULE' },
        }),
      ).toBe(before + 1);
    });
    it('no crea una observación nueva en un grupo histórico y conserva la lectura personal', async () => {
      const f = await moveWithHistory();
      const post = (gid: number) =>
        request(app.getHttpServer())
          .post('/communication/feedback')
          .set('Authorization', `Bearer ${tenantA.profesorToken}`)
          .send({
            studentId: tenantA.estudiante.id,
            groupId: gid,
            subjectId: tenantA.subject.id,
            title: 'Seguimiento',
            content: 'Observación sintética',
          });
      expect((await post(f.old.id)).status).toBe(403);
      expect((await post(f.currentGroup.id)).status).toBe(201);
      const own = await request(app.getHttpServer())
        .get(`/communication/feedback/student/${tenantA.estudiante.id}`)
        .set('Authorization', `Bearer ${tenantA.estudianteToken}`);
      expect(own.status).toBe(200);
      expect(own.body.meta.total).toBe(1);
    });
    it('muestra el grupo actual en el expediente y rechaza notas sin oferta antes de cualquier escritura', async () => {
      const f = await moveWithHistory();
      const own = await request(app.getHttpServer())
        .get(`/performance/students/${tenantA.estudiante.id}/academic?v=2`)
        .set('Authorization', `Bearer ${tenantA.estudianteToken}`);
      expect(own.status).toBe(200);
      expect(own.body.group.id).toBe(f.currentGroup.id);
      expect(own.body.academicPeriod.id).toBe(f.currentPeriod.id);
      await prisma.groupSubject.create({
        data: { groupId: f.currentGroup.id, subjectId: tenantA.subject.id },
      });
      const path = (gid: number) =>
        `/performance/groups/${gid}/students/${tenantA.estudiante.id}/subjects/${tenantA.subject.id}/academic`;
      const write = (gid: number) =>
        request(app.getHttpServer())
          .post(path(gid))
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
          .send({ parcial1: 4.5 });
      expect((await write(f.old.id)).status).toBe(404);
      expect((await write(f.currentGroup.id)).status).toBe(400);
      expect(
        await prisma.studentAcademicRecord.count({
          where: { studentId: tenantA.estudiante.id },
        }),
      ).toBe(0);
      // Simulate a retained record from a previous offering for the same group/subject.
      const historicalOffering = await prisma.academicOffering.create({
        data: {
          groupId: f.currentGroup.id,
          subjectId: tenantA.subject.id,
          academicPeriodId: tenantA.period.id,
        },
      });
      const historical = await prisma.studentAcademicRecord.create({
        data: {
          studentId: tenantA.estudiante.id,
          groupId: f.currentGroup.id,
          subjectId: tenantA.subject.id,
          academicOfferingId: historicalOffering.id,
          notaFinal: 3.1,
        },
      });
      const legacy = await prisma.studentAcademicRecord.create({
        data: {
          studentId: tenantA.estudiante.id,
          groupId: f.currentGroup.id,
          subjectId: tenantA.subject.id,
          notaFinal: 1.2,
          inasistenciasInjustificadas: 10,
        },
      });
      const currentOffering = await prisma.academicOffering.create({
        data: {
          groupId: f.currentGroup.id,
          subjectId: tenantA.subject.id,
          academicPeriodId: f.currentPeriod.id,
        },
      });
      expect((await write(f.currentGroup.id)).status).toBe(201);
      expect(
        await prisma.studentAcademicRecord.findUnique({
          where: { id: historical.id },
        }),
      ).toEqual(historical);
      expect(
        await prisma.studentAcademicRecord.findUnique({
          where: { id: legacy.id },
        }),
      ).toEqual(legacy);
      const current = await request(app.getHttpServer())
        .get(`/performance/students/${tenantA.estudiante.id}/academic?v=2`)
        .set('Authorization', `Bearer ${tenantA.estudianteToken}`);
      expect(current.status).toBe(200);
      expect(current.body.records).toHaveLength(1);
      expect(current.body.records[0].notaFinal).toBe(4.5);
      expect(current.body.legacyRecords).toHaveLength(1);
      expect(current.body.legacyRecords[0].id).toBe(legacy.publicId);
      expect(current.body.summary.promedioGeneral).toBe(4.5);
      expect(current.body.summary.totalInasistencias).toBe(0);
      const roster = await request(app.getHttpServer())
        .get(`/performance/groups/${f.currentGroup.id}/students-academic?v=2`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      expect(roster.status).toBe(200);
      expect(roster.body.students[0].records).toHaveLength(1);
      expect(roster.body.students[0].legacyRecords[0].id).toBe(legacy.publicId);
      expect(roster.body.students[0].promedioGeneral).toBe(4.5);
      const row = await prisma.studentAcademicRecord.findUniqueOrThrow({
        where: {
          studentId_academicOfferingId: {
            studentId: tenantA.estudiante.id,
            academicOfferingId: currentOffering.id,
          },
        },
      });
      const audit = await prisma.auditLog.findFirst({
        where: {
          tableName: 'StudentAcademicRecord',
          recordId: String(row.id),
          userId: tenantA.secretaria.id,
        },
      });
      expect(audit?.action).toBe('CREATE');
      const stale = await request(app.getHttpServer())
        .post(path(f.currentGroup.id))
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ parcial1: 1, expectedAcademicPeriodId: tenantA.period.id });
      expect(stale.status).toBe(409);
      expect(
        await prisma.studentAcademicRecord.findUnique({
          where: { id: row.id },
        }),
      ).toEqual(row);
    });
    it('revierte notas, plantillas y auditoría si falla una evaluación posterior', async () => {
      const f = await moveWithHistory();
      await prisma.groupSubject.create({
        data: { groupId: f.currentGroup.id, subjectId: tenantA.subject.id },
      });
      const offering = await prisma.academicOffering.create({
        data: {
          groupId: f.currentGroup.id,
          subjectId: tenantA.subject.id,
          academicPeriodId: f.currentPeriod.id,
        },
      });
      const other = await prisma.academicOffering.findFirstOrThrow({
        where: { groupId: tenantB.group.id },
      });
      const foreignEval = await prisma.academicEvaluation.create({
        data: { academicOfferingId: other.id, orden: 1, titulo: 'Ajena' },
      });
      const path = `/performance/groups/${f.currentGroup.id}/students/${tenantA.estudiante.id}/subjects/${tenantA.subject.id}/academic`;
      const post = (payload: object) =>
        request(app.getHttpServer())
          .post(path)
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
          .send(payload);
      const beforeAudits = await prisma.auditLog.count();
      expect(
        (
          await post({
            evaluations: [
              { title: 'Parcial válido', grade: 4 },
              { evaluationId: foreignEval.id, title: 'Ajena', grade: 2 },
            ],
          })
        ).status,
      ).toBe(404);
      expect(
        await prisma.academicEvaluation.count({
          where: { academicOfferingId: offering.id },
        }),
      ).toBe(0);
      expect(
        await prisma.studentAcademicRecord.count({
          where: { studentId: tenantA.estudiante.id },
        }),
      ).toBe(0);
      expect(await prisma.auditLog.count()).toBe(beforeAudits);
      // Fail after record has been saved, in the audit step.
      // A synthetic trigger in this disposable DB fails after all grade writes.
      await prisma.$executeRawUnsafe(
        `CREATE FUNCTION rec27_fail_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."tableName" = 'StudentAcademicRecord' THEN RAISE EXCEPTION 'synthetic audit failure'; END IF; RETURN NEW; END $$`,
      );
      await prisma.$executeRawUnsafe(
        `CREATE TRIGGER rec27_fail_audit BEFORE INSERT ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION rec27_fail_audit()`,
      );
      try {
        expect(
          (await post({ evaluations: [{ title: 'Parcial válido', grade: 4 }] }))
            .status,
        ).toBe(500);
        expect(
          await prisma.academicEvaluation.count({
            where: { academicOfferingId: offering.id },
          }),
        ).toBe(0);
        expect(
          await prisma.studentAcademicRecord.count({
            where: { studentId: tenantA.estudiante.id },
          }),
        ).toBe(0);
        expect(await prisma.auditLog.count()).toBe(beforeAudits);
      } finally {
        await prisma.$executeRawUnsafe(
          'DROP TRIGGER rec27_fail_audit ON "AuditLog"',
        );
        await prisma.$executeRawUnsafe('DROP FUNCTION rec27_fail_audit()');
      }
      expect(
        (await post({ evaluations: [{ title: 'Parcial válido', grade: 4 }] }))
          .status,
      ).toBe(201);
      const record = await prisma.studentAcademicRecord.findFirstOrThrow({
        where: { academicOfferingId: offering.id },
      });
      const [evaluation] = await prisma.academicEvaluation.findMany({
        where: { academicOfferingId: offering.id },
      });
      const grade = await prisma.evaluationGrade.findFirstOrThrow({
        where: { academicEvaluationId: evaluation.id },
      });
      expect(
        (
          await post({
            evaluations: [
              {
                evaluationId: evaluation.id,
                title: 'Parcial válido',
                grade: 2,
              },
              {
                evaluationId: evaluation.id,
                title: 'Parcial válido',
                grade: 1,
              },
            ],
          })
        ).status,
      ).toBe(400);
      expect(
        await prisma.studentAcademicRecord.findUnique({
          where: { id: record.id },
        }),
      ).toEqual(record);
      expect(
        await prisma.evaluationGrade.findUnique({ where: { id: grade.id } }),
      ).toEqual(grade);
    });
    it('serializa guardados concurrentes y rechaza una oferta desactivada', async () => {
      const f = await moveWithHistory();
      await prisma.groupSubject.create({
        data: { groupId: f.currentGroup.id, subjectId: tenantA.subject.id },
      });
      const offering = await prisma.academicOffering.create({
        data: {
          groupId: f.currentGroup.id,
          subjectId: tenantA.subject.id,
          academicPeriodId: f.currentPeriod.id,
        },
      });
      const path = `/performance/groups/${f.currentGroup.id}/students/${tenantA.estudiante.id}/subjects/${tenantA.subject.id}/academic`;
      const post = (grade: number, token: string) =>
        request(app.getHttpServer())
          .post(path)
          .set('Authorization', `Bearer ${token}`)
          .send({
            evaluations: [{ title: 'Parcial', grade }],
            expectedOfferingId: offering.id,
          });
      const results = await Promise.all([
        post(4, tenantA.secretariaToken),
        post(2, tenantA.profesorToken),
      ]);
      expect(results.map((r) => r.status)).toEqual([201, 201]);
      expect(
        await prisma.studentAcademicRecord.count({
          where: { academicOfferingId: offering.id },
        }),
      ).toBe(1);
      const record = await prisma.studentAcademicRecord.findFirstOrThrow({
        where: { academicOfferingId: offering.id },
      });
      const templates = await prisma.academicEvaluation.findMany({
        where: { academicOfferingId: offering.id },
      });
      expect(templates).toHaveLength(1);
      const grades = await prisma.evaluationGrade.findMany({
        where: { academicEvaluationId: templates[0].id },
      });
      expect(grades).toHaveLength(1);
      expect(record.notaFinal).toBe(grades[0].nota);
      await prisma.academicOffering.update({
        where: { id: offering.id },
        data: { isActive: false },
      });
      expect((await post(1, tenantA.secretariaToken)).status).toBe(400);
      expect(
        await prisma.studentAcademicRecord.findUnique({
          where: { id: record.id },
        }),
      ).toEqual(record);
    });
    it('no guarda una nota si el cierre del período gana la carrera', async () => {
      const f = await moveWithHistory();
      await prisma.groupSubject.create({
        data: { groupId: f.currentGroup.id, subjectId: tenantA.subject.id },
      });
      const offering = await prisma.academicOffering.create({
        data: {
          groupId: f.currentGroup.id,
          subjectId: tenantA.subject.id,
          academicPeriodId: f.currentPeriod.id,
        },
      });
      const path = `/performance/groups/${f.currentGroup.id}/students/${tenantA.estudiante.id}/subjects/${tenantA.subject.id}/academic`;
      // A concurrent period close holds the row before the grade transaction
      // completes authorization. Observe the actual lock wait, not a guessed delay.
      let pending: Promise<{ status: number }> | undefined;
      await prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT id FROM "AcademicPeriod" WHERE id=${f.currentPeriod.id} FOR NO KEY UPDATE`;
          pending = request(app.getHttpServer())
            .post(path)
            .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
            .send({ parcial1: 4, expectedAcademicPeriodId: f.currentPeriod.id })
            .then((r) => r);
          let waiting = false;
          for (let n = 0; n < 100; n++) {
            const rows = await prisma.$queryRaw<{ waiting: boolean }[]>`
            SELECT EXISTS(SELECT 1 FROM pg_stat_activity
              WHERE pid <> pg_backend_pid() AND wait_event_type='Lock'
                AND query LIKE '%FROM "AcademicPeriod" WHERE id =%FOR SHARE%') AS waiting`;
            if (rows[0].waiting) {
              waiting = true;
              break;
            }
            await new Promise((resolve) => setTimeout(resolve, 50));
          }
          expect(waiting).toBe(true);
          await tx.academicPeriod.update({
            where: { id: f.currentPeriod.id },
            data: { estado: 'CLOSED' },
          });
        },
        { timeout: 15000 },
      );
      expect((await pending)?.status).toBe(409);
      expect(
        await prisma.studentAcademicRecord.count({
          where: { academicOfferingId: offering.id },
        }),
      ).toBe(0);
      expect(
        await prisma.academicEvaluation.count({
          where: { academicOfferingId: offering.id },
        }),
      ).toBe(0);
    });
    it('no autoriza rendimiento de grupo a partir de matrícula histórica ni enumera exalumnos en el grupo operativo', async () => {
      const f = await moveWithHistory();
      const get = (gid: number) =>
        request(app.getHttpServer())
          .get(`/performance/groups/${gid}`)
          .set('Authorization', `Bearer ${tenantA.estudianteToken}`);
      expect((await get(f.old.id)).status).toBe(403);
      expect((await get(f.currentGroup.id)).status).toBe(200);
      const roster = await request(app.getHttpServer())
        .get(`/performance/groups/${f.old.id}/students-academic`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      expect(roster.status).toBe(200);
      expect(roster.body.students).toEqual([]);
    });
  });

  // ─── USERS ────────────────────────────────────────────────────────
  describe('Users: Secretaria A no ve usuarios de B', () => {
    it('GET /users no devuelve usuarios de B', async () => {
      const res = await request(app.getHttpServer())
        .get('/users')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      expect(res.status).toBe(200);
      const emails = (res.body.data ?? res.body).map((u: any) => u.email);
      expect(emails).not.toContain(tenantB.secretaria.email);
      expect(emails).not.toContain(tenantB.profesor.email);
      expect(emails).not.toContain(tenantB.estudiante.email);
    });

    it('GET /users/:id de usuario B → 400/403', async () => {
      const res = await request(app.getHttpServer())
        .get(`/users/${tenantB.estudiante.publicId}`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      expect([400, 403]).toContain(res.status);
    });
  });

  // ─── ACADEMIC ─────────────────────────────────────────────────────
  describe('Academic: Secretaria A no ve datos académicos de B', () => {
    it('GET /academic/groups no devuelve grupos de B', async () => {
      const res = await request(app.getHttpServer())
        .get('/academic/groups')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      expect(res.status).toBe(200);
      const names = (res.body.data ?? res.body).map(
        (g: any) => g.nombre ?? g.name,
      );
      expect(names).not.toContain(tenantB.group.nombre);
    });

    it('GET /academic/grades no devuelve grados de B', async () => {
      const res = await request(app.getHttpServer())
        .get('/academic/grades')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      expect(res.status).toBe(200);
      const names = (res.body.data ?? res.body).map(
        (g: any) => g.nombre ?? g.name,
      );
      expect(names).not.toContain(tenantB.grade.nombre);
    });

    it('GET /academic/subjects no devuelve materias de B', async () => {
      const res = await request(app.getHttpServer())
        .get('/academic/subjects')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      expect(res.status).toBe(200);
      const names = (res.body.data ?? res.body).map(
        (s: any) => s.nombre ?? s.name,
      );
      expect(names).not.toContain(tenantB.subject.nombre);
    });
  });

  // ─── MATERIALS ────────────────────────────────────────────────────
  describe('Materials: Profesor A no ve materiales de B', () => {
    it('GET /materials/study no devuelve materiales de B', async () => {
      const res = await request(app.getHttpServer())
        .get('/materials/study')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`);
      expect(res.status).toBe(200);
      const titles = (res.body.data ?? res.body).map((m: any) => m.title);
      expect(titles).not.toContain(tenantB.material.title);
    });

    it('PUT /materials/study/:id de B no modifica el material', async () => {
      const res = await request(app.getHttpServer())
        .put(`/materials/study/${tenantB.material.id}`)
        .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        .send({ title: 'Modificado por A' });
      expect([403, 404]).toContain(res.status);

      const material = await prisma.studyMaterial.findUnique({
        where: { id: tenantB.material.id },
      });
      expect(material?.title).toBe(tenantB.material.title);
    });

    it('DELETE /materials/study/:id de B no elimina el material', async () => {
      const res = await request(app.getHttpServer())
        .delete(`/materials/study/${tenantB.material.id}`)
        .set('Authorization', `Bearer ${tenantA.profesorToken}`);
      expect([403, 404]).toContain(res.status);

      const material = await prisma.studyMaterial.findUnique({
        where: { id: tenantB.material.id },
      });
      expect(material).not.toBeNull();
    });
  });

  // ─── SCHEDULE ─────────────────────────────────────────────────────
  describe('Schedule: Profesor A no ve horarios de B', () => {
    it('GET /schedule/groups/:groupId/entries de grupo B → 403/404', async () => {
      const res = await request(app.getHttpServer())
        .get(`/schedule/groups/${tenantB.group.id}/entries`)
        .set('Authorization', `Bearer ${tenantA.profesorToken}`);
      expect([403, 404]).toContain(res.status);
    });
  });

  // ─── RECOVERY ─────────────────────────────────────────────────────
  describe('Recovery: Secretaria A no ve solicitudes de B', () => {
    it('GET /recovery/requests de B → 403/404', async () => {
      const res = await request(app.getHttpServer())
        .get(`/recovery/groups/${tenantB.group.id}/requests`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      expect([403, 404]).toContain(res.status);
    });

    it('PATCH /recovery/requests/:id/status de B → 403', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/recovery/requests/${tenantB.recoveryRequest.id}/status`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ status: 'APPROVED' });
      expect(res.status).toBe(403);
    });
  });

  // ─── PERFORMANCE ──────────────────────────────────────────────────
  describe('Performance: Profesor A no ve rendimiento de B', () => {
    it('GET /performance/groups/:groupId de grupo B → 403/404', async () => {
      const res = await request(app.getHttpServer())
        .get(`/performance/groups/${tenantB.group.id}`)
        .set('Authorization', `Bearer ${tenantA.profesorToken}`);
      expect([403, 404]).toContain(res.status);
    });
  });

  // ─── COMMUNICATION ────────────────────────────────────────────────
  describe('Communication: Mensajes entre tenants bloqueados', () => {
    it('POST /communication/messages de A a usuario B → 400/403', async () => {
      const res = await request(app.getHttpServer())
        .post('/communication/messages')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        .send({ recipientId: tenantB.estudiante.id, content: 'Hola' });
      expect([400, 403]).toContain(res.status);
    });
  });

  // ─── ESTUDIANTE: auto-limitación ──────────────────────────────────
  describe('Estudiante solo ve sus propios datos', () => {
    it('Estudiante A no ve perfil de estudiante B', async () => {
      const res = await request(app.getHttpServer())
        .get(`/users/${tenantB.estudiante.publicId}`)
        .set('Authorization', `Bearer ${tenantA.estudianteToken}`);
      expect(res.status).toBe(403);
    });
  });
});
