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
      await prisma.groupSubject.create({
        data: {
          groupId: f.currentGroup.id,
          subjectId: tenantA.subject.id,
          academicPeriodId: f.currentPeriod.id,
        },
      });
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
                AND query LIKE '%FROM "AcademicPeriod" WHERE "institutionId" =%FOR SHARE%') AS waiting`;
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

  describe('Lectura académica coherente bajo concurrencia', () => {
    it('devuelve una sola versión de nota, evaluación y política aunque un escritor confirme entre consultas', async () => {
      const school = tenantA.institution.id;
      const offering = await prisma.academicOffering.findFirstOrThrow({
        where: { groupId: tenantA.group.id, subjectId: tenantA.subject.id },
      });
      const enrollment = await prisma.studentGroup.findFirstOrThrow({
        where: { studentId: tenantA.estudiante.id, groupId: tenantA.group.id },
      });
      await prisma.groupSubject.create({
        data: { groupId: tenantA.group.id, subjectId: tenantA.subject.id },
      });
      await prisma.institutionGradingPolicy.create({
        data: { institutionId: school, passingThreshold: 3 },
      });
      const record = await prisma.studentAcademicRecord.create({
        data: {
          studentId: tenantA.estudiante.id,
          groupId: tenantA.group.id,
          subjectId: tenantA.subject.id,
          academicOfferingId: offering.id,
          notaFinal: 4,
          finalSource: 'COMPUTED',
        },
      });
      const template = await prisma.academicEvaluation.create({
        data: {
          academicOfferingId: offering.id,
          titulo: 'Lectura coherente',
          orden: 1,
          termSlot: 2,
        },
      });
      const evaluation = await prisma.evaluationGrade.create({
        data: {
          academicEvaluationId: template.id,
          studentGroupId: enrollment.id,
          nota: 4,
        },
      });
      const readGroup = () =>
        request(app.getHttpServer())
          .get(`/performance/groups/${tenantA.group.id}/students-academic?v=2`)
          .set('Authorization', `Bearer ${tenantA.profesorToken}`)
          .then((r) => r);
      const readStudent = () =>
        request(app.getHttpServer())
          .get(`/performance/students/${tenantA.estudiante.id}/academic?v=2`)
          .set('Authorization', `Bearer ${tenantA.estudianteToken}`)
          .then((r) => r);
      let pending: ReturnType<typeof readGroup>[] = [];
      try {
        // A synthetic writer holds only this test table's lock. Both readers
        // have read the prior record before they attempt the evaluation query.
        await prisma.$transaction(
          async (tx) => {
            await tx.$executeRaw`LOCK TABLE "EvaluationGrade" IN ACCESS EXCLUSIVE MODE`;
            pending = [readGroup(), readStudent()];
            let waiting = 0;
            for (let n = 0; n < 120; n++) {
              const [state] = await prisma.$queryRaw<{ waiting: number }[]>`
              SELECT count(*)::int AS waiting FROM pg_stat_activity
              WHERE datname=current_database() AND pid <> pg_backend_pid()
                AND wait_event_type = 'Lock' AND query LIKE '%"EvaluationGrade"%'
            `;
              waiting = state.waiting;
              if (waiting >= 2) break;
              await new Promise((resolve) => setTimeout(resolve, 25));
            }
            expect(waiting).toBeGreaterThanOrEqual(2);
            await tx.studentAcademicRecord.update({
              where: { id: record.id },
              data: { notaFinal: 2 },
            });
            await tx.evaluationGrade.update({
              where: { id: evaluation.id },
              data: { nota: 2 },
            });
            await tx.institutionGradingPolicy.update({
              where: { institutionId: school },
              data: { passingThreshold: 4.5 },
            });
          },
          { timeout: 15000 },
        );
        const [group, student] = await Promise.all(pending);
        expect([group.status, student.status]).toEqual([200, 200]);
        expect(group.body.academicPeriod.id).toBe(tenantA.period.id);
        expect(group.body.stats.passingThreshold).toBe(3);
        expect(group.body.students[0].records[0]).toMatchObject({
          notaFinal: 4,
          promedioMateria: 4,
          evaluaciones: [{ nota: 4 }],
        });
        expect(student.body.simulatorInputs.passingThreshold).toBe(3);
        expect(student.body.records[0]).toMatchObject({
          notaFinal: 4,
          promedioMateria: 4,
          evaluaciones: [{ grade: 4 }],
        });
        const [nextGroup, nextStudent] = await Promise.all([
          readGroup(),
          readStudent(),
        ]);
        expect([nextGroup.status, nextStudent.status]).toEqual([200, 200]);
        expect(nextGroup.body.stats.passingThreshold).toBe(4.5);
        expect(nextGroup.body.students[0].records[0]).toMatchObject({
          notaFinal: 2,
          promedioMateria: 2,
          evaluaciones: [{ nota: 2 }],
        });
        expect(nextStudent.body.simulatorInputs.passingThreshold).toBe(4.5);
        expect(nextStudent.body.records[0]).toMatchObject({
          notaFinal: 2,
          promedioMateria: 2,
          evaluaciones: [{ grade: 2 }],
        });
        expect(
          (
            await prisma.studentAcademicRecord.findUniqueOrThrow({
              where: { id: record.id },
            })
          ).notaFinal,
        ).toBe(2);
        expect(
          (
            await prisma.evaluationGrade.findUniqueOrThrow({
              where: { id: evaluation.id },
            })
          ).nota,
        ).toBe(2);
      } finally {
        await Promise.allSettled(pending);
      }
    });

    it('no expone un grado de otro colegio en una matrícula históricamente inconsistente', async () => {
      await prisma.groupSubject.create({
        data: { groupId: tenantA.group.id, subjectId: tenantA.subject.id },
      });
      const offering = await prisma.academicOffering.findFirstOrThrow({
        where: { groupId: tenantA.group.id, subjectId: tenantA.subject.id },
      });

      // Group.gradeId is a simple FK. This malformed relation can exist in
      // imported data even though normal catalog writes validate its tenant.
      await prisma.group.update({
        where: { id: tenantA.group.id },
        data: { gradeId: tenantB.grade.id },
      });
      const student = await request(app.getHttpServer())
        .get(`/performance/students/${tenantA.estudiante.id}/academic?v=2`)
        .set('Authorization', `Bearer ${tenantA.estudianteToken}`);
      expect(student.status).toBe(404);
      expect(JSON.stringify(student.body)).not.toContain(tenantB.grade.nombre);
      const roster = await request(app.getHttpServer())
        .get(`/performance/groups/${tenantA.group.id}/students-academic?v=2`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      expect(roster.status).toBe(403);
      const gradeWrite = await request(app.getHttpServer())
        .post(
          `/performance/groups/${tenantA.group.id}/students/${tenantA.estudiante.id}/subjects/${tenantA.subject.id}/academic`,
        )
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ finalOverride: 4 });
      expect(gradeWrite.status).toBe(403);
      const templateWrite = await request(app.getHttpServer())
        .post(`/academic/offerings/${offering.id}/evaluations`)
        .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        .send({ titulo: 'No autorizada' });
      expect(templateWrite.status).toBe(403);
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

      expect(
        (
          await prisma.group.findUniqueOrThrow({
            where: { id: tenantA.group.id },
          })
        ).gradeId,
      ).toBe(tenantB.grade.id);
    });

    it('rechaza períodos activos ambiguos y no mezcla estudiantes ni notas de dos períodos', async () => {
      const school = tenantA.institution.id;
      const second = await prisma.academicPeriod.create({
        data: {
          institutionId: school,
          nombre: 'Segundo activo importado',
          codigo: 'DUPLICADO-C62',
          estado: 'ACTIVE',
          fechaInicio: new Date('2027-01-01'),
          fechaFin: new Date('2027-12-31'),
        },
      });
      await prisma.studentGroup.create({
        data: {
          studentId: tenantA.estudiante.id,
          groupId: tenantA.group.id,
          academicPeriodId: second.id,
        },
      });
      const read = (path: string, token = tenantA.secretariaToken) =>
        request(app.getHttpServer())
          .get(path)
          .set('Authorization', `Bearer ${token}`);
      for (const version of ['', '?v=2']) {
        expect(
          (
            await read(
              `/performance/groups/${tenantA.group.id}/students-academic${version}`,
            )
          ).status,
        ).toBe(409);
        expect(
          (
            await read(
              `/performance/students/${tenantA.estudiante.id}/academic${version}`,
              tenantA.estudianteToken,
            )
          ).status,
        ).toBe(409);
      }
      const other = await read(
        `/performance/groups/${tenantB.group.id}/students-academic?v=2`,
        tenantB.secretariaToken,
      );
      expect(other.status).toBe(200);
      expect(other.body.academicPeriod.id).toBe(tenantB.period.id);
      expect(
        (
          await prisma.academicPeriod.findUniqueOrThrow({
            where: { id: second.id },
          })
        ).estado,
      ).toBe('ACTIVE');
      await prisma.academicPeriod.update({
        where: { id: second.id },
        data: { estado: 'CLOSED' },
      });
      const repaired = await read(
        `/performance/groups/${tenantA.group.id}/students-academic?v=2`,
      );
      expect(repaired.status).toBe(200);
      expect(repaired.body.academicPeriod.id).toBe(tenantA.period.id);
      expect(repaired.body.students.map((entry) => entry.student.id)).toEqual([
        tenantA.estudiante.id,
      ]);
    });
  });

  describe('Evaluaciones: autorización, metadatos compartidos y conservación', () => {
    async function setup() {
      const own = await prisma.academicOffering.findFirstOrThrow({
        where: { groupId: tenantA.group.id, subjectId: tenantA.subject.id },
      });
      await prisma.groupSubject.create({
        data: { groupId: tenantA.group.id, subjectId: tenantA.subject.id },
      });
      const otherSubject = await prisma.subject.create({
        data: {
          institutionId: tenantA.institution.id,
          nombre: 'Materia sin asignación',
        },
      });
      await prisma.groupSubject.create({
        data: { groupId: tenantA.group.id, subjectId: otherSubject.id },
      });
      const other = await prisma.academicOffering.create({
        data: {
          groupId: tenantA.group.id,
          subjectId: otherSubject.id,
          academicPeriodId: tenantA.period.id,
        },
      });
      const create = (
        id: number,
        payload: object,
        token = tenantA.profesorToken,
      ) =>
        request(app.getHttpServer())
          .post(`/academic/offerings/${id}/evaluations`)
          .set('Authorization', `Bearer ${token}`)
          .send(payload);
      const update = (
        id: number,
        payload: object,
        token = tenantA.profesorToken,
      ) =>
        request(app.getHttpServer())
          .put(`/academic/evaluations/${id}`)
          .set('Authorization', `Bearer ${token}`)
          .send(payload);
      const remove = (id: number, token = tenantA.profesorToken) =>
        request(app.getHttpServer())
          .delete(`/academic/evaluations/${id}`)
          .set('Authorization', `Bearer ${token}`);
      const grade = (
        studentId: number,
        subjectId: number,
        payload: object,
        token = tenantA.secretariaToken,
      ) =>
        request(app.getHttpServer())
          .post(
            `/performance/groups/${tenantA.group.id}/students/${studentId}/subjects/${subjectId}/academic`,
          )
          .set('Authorization', `Bearer ${token}`)
          .send(payload);
      return { own, other, otherSubject, create, update, remove, grade };
    }
    it('bloquea notas y CRUD de evaluaciones en ambos períodos activos ambiguos hasta cierre explícito', async () => {
      const f = await setup();
      const school = tenantA.institution.id;
      const studentId = tenantA.estudiante.id;
      const subjectId = tenantA.subject.id;
      const first = await prisma.academicPeriod.findUniqueOrThrow({
        where: { id: tenantA.period.id },
      });
      const second = await prisma.academicPeriod.create({
        data: {
          institutionId: school,
          nombre: 'Segundo activo C64',
          codigo: 'C64-ACTIVO-DUP',
          estado: 'ACTIVE',
          fechaInicio: new Date('2027-01-01'),
          fechaFin: new Date('2027-12-31'),
        },
      });
      const otherOffering = await prisma.academicOffering.create({
        data: {
          academicPeriodId: second.id,
          groupId: tenantA.group.id,
          subjectId,
        },
      });
      const firstEnrollment = await prisma.studentGroup.findFirstOrThrow({
        where: {
          studentId,
          groupId: tenantA.group.id,
          academicPeriodId: first.id,
        },
      });
      const secondEnrollment = await prisma.studentGroup.create({
        data: {
          studentId,
          groupId: tenantA.group.id,
          academicPeriodId: second.id,
        },
      });
      const cases = [
        {
          period: first,
          offering: f.own,
          enrollment: firstEnrollment,
          grade: 4,
        },
        {
          period: second,
          offering: otherOffering,
          enrollment: secondEnrollment,
          grade: 2,
        },
      ];
      const historical = await Promise.all(
        cases.map(async (entry) => {
          const record = await prisma.studentAcademicRecord.create({
            data: {
              studentId,
              groupId: tenantA.group.id,
              subjectId,
              academicOfferingId: entry.offering.id,
              notaFinal: entry.grade,
              finalSource: 'COMPUTED',
            },
          });
          const template = await prisma.academicEvaluation.create({
            data: {
              academicOfferingId: entry.offering.id,
              titulo: 'Parcial 1',
              orden: 1,
              termSlot: 1,
            },
          });
          const evaluation = await prisma.evaluationGrade.create({
            data: {
              academicEvaluationId: template.id,
              studentGroupId: entry.enrollment.id,
              nota: entry.grade,
            },
          });
          const empty = await prisma.academicEvaluation.create({
            data: {
              academicOfferingId: entry.offering.id,
              titulo: 'Sin notas',
              orden: 2,
            },
          });
          return { ...entry, record, template, evaluation, empty };
        }),
      );
      const auditCount = () =>
        prisma.auditLog.count({ where: { institutionId: school } });
      const before = await auditCount();
      const legacy = await f.grade(
        studentId,
        subjectId,
        { parcial1: 3.5 },
        tenantA.profesorToken,
      );
      expect(legacy.status).toBe(409);
      expect(legacy.body.message).toMatch(/más de un período/);
      for (const row of historical) {
        for (const payload of [
          { expectedAcademicPeriodId: row.period.id, parcial1: 3.5 },
          {
            expectedOfferingId: row.offering.id,
            evaluations: [
              {
                evaluationId: row.template.id,
                title: row.template.titulo,
                grade: 3.5,
                updateMetadata: false,
              },
            ],
          },
          {
            expectedAcademicPeriodId: row.period.id,
            expectedOfferingId: row.offering.id,
            finalOverride: 3.5,
          },
        ]) {
          expect((await f.grade(studentId, subjectId, payload)).status).toBe(
            409,
          );
        }
        expect(
          (await f.create(row.offering.id, { titulo: 'No crear' })).status,
        ).toBe(409);
        expect(
          (await f.update(row.empty.id, { titulo: 'No modificar' })).status,
        ).toBe(409);
        expect((await f.remove(row.empty.id)).status).toBe(409);
        expect(
          await prisma.studentAcademicRecord.findUniqueOrThrow({
            where: { id: row.record.id },
          }),
        ).toEqual(row.record);
        expect(
          await prisma.evaluationGrade.findUniqueOrThrow({
            where: { id: row.evaluation.id },
          }),
        ).toEqual(row.evaluation);
        expect(
          await prisma.academicEvaluation.findUniqueOrThrow({
            where: { id: row.empty.id },
          }),
        ).toEqual(row.empty);
        expect(
          await prisma.academicEvaluation.count({
            where: { academicOfferingId: row.offering.id },
          }),
        ).toBe(2);
        expect(
          (
            await prisma.academicPeriod.findUniqueOrThrow({
              where: { id: row.period.id },
            })
          ).estado,
        ).toBe('ACTIVE');
      }
      // League GETs also materialize derived snapshots; an ambiguous period
      // must not create a scoreboard for an arbitrary selection.
      for (const path of [
        `/performance/groups/${tenantA.group.id}`,
        `/performance/grades/${tenantA.grade.id}/ranking`,
      ]) {
        const response = await request(app.getHttpServer())
          .get(path)
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
        expect(response.status).toBe(409);
      }
      expect(
        await prisma.gradePerformance.count({
          where: { groupId: tenantA.group.id },
        }),
      ).toBe(0);
      expect(await auditCount()).toBe(before);

      // An unrelated institution continues writing to its own unique period.
      await prisma.groupSubject.create({
        data: { groupId: tenantB.group.id, subjectId: tenantB.subject.id },
      });
      const foreign = await request(app.getHttpServer())
        .post(
          `/performance/groups/${tenantB.group.id}/students/${tenantB.estudiante.id}/subjects/${tenantB.subject.id}/academic`,
        )
        .set('Authorization', `Bearer ${tenantB.secretariaToken}`)
        .send({ parcial1: 3.2 });
      expect(foreign.status).toBe(201);
      expect(foreign.body.final.value).toBe(3.2);
      expect(await auditCount()).toBe(before);

      // Repair is an existing, explicit authorized period transition, not an
      // automatic selection or mutation inside the grade/template endpoint.
      const closed = await request(app.getHttpServer())
        .put(`/academic/periods/${second.id}/close`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      expect(closed.status).toBe(200);
      expect(closed.body.estado).toBe('CLOSED');
      expect(
        (
          await f.grade(studentId, subjectId, {
            expectedAcademicPeriodId: second.id,
            parcial1: 3.5,
          })
        ).status,
      ).toBe(409);
      expect(
        (await f.create(otherOffering.id, { titulo: 'No histórico' })).status,
      ).toBe(409);
      const valid = await f.grade(studentId, subjectId, { parcial1: 3.5 });
      expect(valid.status).toBe(201);
      expect(valid.body.final.value).toBe(3.5);
      expect(
        (await f.create(f.own.id, { titulo: 'Actual', orden: 3 })).status,
      ).toBe(201);
      expect(
        await prisma.studentAcademicRecord.findUniqueOrThrow({
          where: { id: historical[1].record.id },
        }),
      ).toEqual(historical[1].record);
      expect(
        await prisma.evaluationGrade.findUniqueOrThrow({
          where: { id: historical[1].evaluation.id },
        }),
      ).toEqual(historical[1].evaluation);
      expect(
        await prisma.academicEvaluation.findUniqueOrThrow({
          where: { id: historical[1].empty.id },
        }),
      ).toEqual(historical[1].empty);
    });

    it('persiste el corte explícito de una evaluación sin inferir ni modificar cortes históricos', async () => {
      const f = await setup();
      const legacy = await f.create(f.own.id, {
        titulo: 'Sin corte histórico',
        orden: 1,
      });
      expect(legacy.status).toBe(201);
      expect(legacy.body.termSlot).toBeNull();
      const withoutCut = await f.create(f.own.id, {
        titulo: 'Sin corte explícito',
        orden: 2,
        termSlot: null,
        competencyCategory: 'COGNITIVE',
      });
      expect(withoutCut.status).toBe(201);
      expect(withoutCut.body.termSlot).toBeNull();
      for (const termSlot of [0, 5, 1.5, '2', true]) {
        expect(
          (await f.create(f.own.id, { titulo: 'Inválida', termSlot })).status,
        ).toBe(400);
      }
      const added = await f.create(f.own.id, {
        titulo: 'Competencia del corte 4',
        termSlot: 4,
        competencyCategory: 'PROCEDURAL',
      });
      expect(added.status).toBe(201);
      expect(added.body.termSlot).toBe(4);
      expect(added.body.competencyCategory).toBe('PROCEDURAL');
      expect(
        (await f.create(f.other.id, { titulo: 'Ajena', termSlot: 2 })).status,
      ).toBe(403);
      const stored = await prisma.academicEvaluation.findMany({
        where: { academicOfferingId: f.own.id },
        orderBy: { orden: 'asc' },
      });
      expect(stored.map((ev) => ev.termSlot)).toEqual([null, null, 4]);
      const audit = await prisma.auditLog.findFirstOrThrow({
        where: {
          institutionId: tenantA.institution.id,
          tableName: 'AcademicEvaluation',
          recordId: String(added.body.id),
          action: 'CREATE',
        },
      });
      expect(audit.newValues).toMatchObject({ termSlot: 4 });
      expect((await f.update(added.body.id, { termSlot: 1 })).status).toBe(400);
      expect(
        (
          await prisma.academicEvaluation.findUniqueOrThrow({
            where: { id: added.body.id },
          })
        ).termSlot,
      ).toBe(4);
    });
    it('no deja que el profesor modifique evaluaciones de otra materia del mismo grupo', async () => {
      const f = await setup();
      const foreign = await prisma.academicEvaluation.create({
        data: { academicOfferingId: f.other.id, titulo: 'Privada', orden: 1 },
      });
      expect(
        (await f.create(f.other.id, { titulo: 'No asignada', orden: 2 }))
          .status,
      ).toBe(403);
      expect(
        (await f.update(foreign.id, { titulo: 'Cambio no autorizado' })).status,
      ).toBe(403);
      expect((await f.remove(foreign.id)).status).toBe(403);
      expect(
        await prisma.academicEvaluation.findUnique({
          where: { id: foreign.id },
        }),
      ).toEqual(foreign);
      expect(
        (await f.create(f.own.id, { titulo: 'Autorizada', orden: 1 })).status,
      ).toBe(201);
      const remote = await prisma.academicOffering.findFirstOrThrow({
        where: { groupId: tenantB.group.id },
      });
      expect(
        (await f.create(remote.id, { titulo: 'Otro colegio', orden: 1 }))
          .status,
      ).toBe(404);
    });
    it('rechaza escrituras sobre período cerrado y oferta desactivada', async () => {
      const f = await setup();
      const ev = await prisma.academicEvaluation.create({
        data: { academicOfferingId: f.own.id, titulo: 'Cerrada', orden: 1 },
      });
      await prisma.academicPeriod.update({
        where: { id: tenantA.period.id },
        data: { estado: 'CLOSED' },
      });
      expect(
        (
          await f.create(
            f.own.id,
            { titulo: 'No', orden: 2 },
            tenantA.secretariaToken,
          )
        ).status,
      ).toBe(409);
      expect(
        (await f.update(ev.id, { titulo: 'No' }, tenantA.secretariaToken))
          .status,
      ).toBe(409);
      expect((await f.remove(ev.id, tenantA.secretariaToken)).status).toBe(409);
      expect(
        await prisma.academicEvaluation.findUnique({ where: { id: ev.id } }),
      ).toEqual(ev);
      await prisma.academicPeriod.update({
        where: { id: tenantA.period.id },
        data: { estado: 'ACTIVE' },
      });
      await prisma.academicOffering.update({
        where: { id: f.own.id },
        data: { isActive: false },
      });
      expect(
        (
          await f.create(
            f.own.id,
            { titulo: 'No', orden: 2 },
            tenantA.secretariaToken,
          )
        ).status,
      ).toBe(400);
    });
    it('protege las notas guardadas contra borrado de plantilla y cambio de ponderación', async () => {
      const f = await setup();
      const added = await f.create(f.own.id, {
        titulo: 'Quiz',
        orden: 1,
        porcentaje: 50,
      });
      expect(added.status).toBe(201);
      const evId = added.body.id;
      expect(
        (
          await f.grade(tenantA.estudiante.id, tenantA.subject.id, {
            evaluations: [
              { evaluationId: evId, title: 'Quiz', grade: 4, weight: 50 },
            ],
          })
        ).status,
      ).toBe(201);
      const original = await prisma.evaluationGrade.findFirstOrThrow({
        where: { academicEvaluationId: evId },
      });
      const previous = await prisma.studentAcademicRecord.findFirstOrThrow({
        where: { academicOfferingId: f.own.id },
      });
      expect((await f.remove(evId)).status).toBe(409);
      expect((await f.update(evId, { porcentaje: 20 })).status).toBe(409);
      expect(
        await prisma.evaluationGrade.findUnique({ where: { id: original.id } }),
      ).toEqual(original);
      expect(
        await prisma.studentAcademicRecord.findUnique({
          where: { id: previous.id },
        }),
      ).toEqual(previous);
      expect((await f.update(evId, { titulo: 'Quiz corregido' })).status).toBe(
        200,
      );
      const blank = await f.create(f.own.id, { titulo: 'Sin notas', orden: 2 });
      expect((await f.remove(blank.body.id)).status).toBe(200);
    });
    it('impide que la edición de un alumno cambie la plantilla de otros alumnos', async () => {
      const f = await setup();
      const second = await prisma.user.create({
        data: {
          institutionId: tenantA.institution.id,
          nombres: 'Segundo',
          apellidos: 'Alumno',
          email: 'second-eval@test.edu',
          password: HASHED_PASSWORD,
          role: 'ESTUDIANTE',
        },
      });
      await prisma.studentGroup.create({
        data: {
          studentId: second.id,
          groupId: tenantA.group.id,
          academicPeriodId: tenantA.period.id,
        },
      });
      const added = await f.create(f.own.id, {
        titulo: 'Común',
        porcentaje: 50,
        orden: 1,
      });
      expect(added.status).toBe(201);
      const evId = added.body.id;
      expect(
        (
          await f.grade(tenantA.estudiante.id, tenantA.subject.id, {
            evaluations: [
              { evaluationId: evId, title: 'Común', weight: 50, grade: 4 },
            ],
          })
        ).status,
      ).toBe(201);
      const prior = await prisma.studentAcademicRecord.findFirstOrThrow({
        where: {
          studentId: tenantA.estudiante.id,
          academicOfferingId: f.own.id,
        },
      });
      expect(
        (
          await f.grade(second.id, tenantA.subject.id, {
            evaluations: [
              { evaluationId: evId, title: 'Común', weight: 20, grade: 2 },
            ],
          })
        ).status,
      ).toBe(409);
      expect(
        await prisma.studentAcademicRecord.findUnique({
          where: { id: prior.id },
        }),
      ).toEqual(prior);
      expect(
        (
          await prisma.academicEvaluation.findUniqueOrThrow({
            where: { id: evId },
          })
        ).porcentaje,
      ).toBe(50);
      expect(
        (
          await f.grade(second.id, tenantA.subject.id, {
            evaluations: [
              { evaluationId: evId, title: 'Común', weight: 50, grade: 2 },
            ],
          })
        ).status,
      ).toBe(201);
      expect(
        await prisma.evaluationGrade.count({
          where: { academicEvaluationId: evId },
        }),
      ).toBe(2);
    });
    it('limita la consulta de notas a materias asignadas, salvo dirección de grupo', async () => {
      const f = await setup();
      const ownRecord = await prisma.studentAcademicRecord.create({
        data: {
          studentId: tenantA.estudiante.id,
          groupId: tenantA.group.id,
          subjectId: tenantA.subject.id,
          academicOfferingId: f.own.id,
          notaFinal: 4,
        },
      });
      const otherRecord = await prisma.studentAcademicRecord.create({
        data: {
          studentId: tenantA.estudiante.id,
          groupId: tenantA.group.id,
          subjectId: f.otherSubject.id,
          academicOfferingId: f.other.id,
          notaFinal: 1,
        },
      });
      const read = (path: string, token = tenantA.profesorToken) =>
        request(app.getHttpServer())
          .get(path)
          .set('Authorization', `Bearer ${token}`);
      const own = await read(
        `/performance/students/${tenantA.estudiante.id}/academic?v=2`,
      );
      expect(own.status).toBe(200);
      expect(own.body.records.map((r) => r.id)).toEqual([ownRecord.publicId]);
      expect(own.body.summary.promedioGeneral).toBe(4);
      const roster = await read(
        `/performance/groups/${tenantA.group.id}/students-academic?v=2`,
      );
      expect(roster.status).toBe(200);
      expect(roster.body.students[0].records.map((r) => r.id)).toEqual([
        ownRecord.publicId,
      ]);
      expect(roster.body.subjects.map((s) => s.id)).toEqual([
        tenantA.subject.id,
      ]);
      const offerings = await read(
        `/academic/groups/${tenantA.group.id}/offerings`,
      );
      expect(offerings.status).toBe(200);
      expect(offerings.body.map((o) => o.id)).toEqual([f.own.id]);
      expect(
        (await read(`/academic/offerings/${f.other.id}/evaluations`)).status,
      ).toBe(403);
      await prisma.group.update({
        where: { id: tenantA.group.id },
        data: { directorId: tenantA.profesor.id },
      });
      const director = await read(
        `/performance/students/${tenantA.estudiante.id}/academic?v=2`,
      );
      expect(new Set(director.body.records.map((r) => r.id))).toEqual(
        new Set([ownRecord.publicId, otherRecord.publicId]),
      );
      const student = await read(
        `/performance/students/${tenantA.estudiante.id}/academic?v=2`,
        tenantA.estudianteToken,
      );
      expect(student.body.records).toHaveLength(2);
    });
    it('serializa creación sin orden y borrado contra guardado de notas', async () => {
      const f = await setup();
      const results = await Promise.all([
        f.create(f.own.id, { titulo: 'Primera' }, tenantA.profesorToken),
        f.create(f.own.id, { titulo: 'Segunda' }, tenantA.secretariaToken),
      ]);
      expect(results.map((r) => r.status)).toEqual([201, 201]);
      expect(new Set(results.map((r) => r.body.orden)).size).toBe(2);
      const ev = results[0].body;
      const [saved, deleted] = await Promise.all([
        f.grade(tenantA.estudiante.id, tenantA.subject.id, {
          evaluations: [
            {
              evaluationId: ev.id,
              title: ev.titulo,
              updateMetadata: false,
              grade: 4,
            },
          ],
        }),
        f.remove(ev.id, tenantA.profesorToken),
      ]);
      if (saved.status === 201) {
        expect(deleted.status).toBe(409);
        expect(
          await prisma.evaluationGrade.count({
            where: { academicEvaluationId: ev.id },
          }),
        ).toBe(1);
      } else {
        expect(saved.status).toBe(404);
        expect(deleted.status).toBe(200);
        expect(
          await prisma.evaluationGrade.count({
            where: { academicEvaluationId: ev.id },
          }),
        ).toBe(0);
        expect(
          await prisma.studentAcademicRecord.count({
            where: { academicOfferingId: f.own.id },
          }),
        ).toBe(0);
      }
    });
    it('el guardado de una nota no restaura metadatos obsoletos y audita plantillas', async () => {
      const f = await setup();
      const auditStart =
        (await prisma.auditLog.aggregate({ _max: { id: true } }))._max.id ?? 0;
      const response = await f.create(f.own.id, {
        titulo: 'Original',
        orden: 1,
        porcentaje: 50,
      });
      expect(response.status).toBe(201);
      const ev = response.body;
      expect(
        (
          await f.grade(tenantA.estudiante.id, tenantA.subject.id, {
            evaluations: [
              { evaluationId: ev.id, title: 'Original', weight: 50, grade: 4 },
            ],
          })
        ).status,
      ).toBe(201);
      expect(
        (await f.update(ev.id, { titulo: 'Nombre actualizado' })).status,
      ).toBe(200);
      expect(
        (
          await f.grade(tenantA.estudiante.id, tenantA.subject.id, {
            evaluations: [
              {
                evaluationId: ev.id,
                title: 'Original',
                weight: 50,
                grade: 3.5,
                updateMetadata: false,
              },
            ],
          })
        ).status,
      ).toBe(201);
      expect(
        (
          await prisma.academicEvaluation.findUniqueOrThrow({
            where: { id: ev.id },
          })
        ).titulo,
      ).toBe('Nombre actualizado');
      const stale = await f.grade(tenantA.estudiante.id, tenantA.subject.id, {
        evaluations: [
          {
            evaluationId: ev.id,
            title: 'Otro',
            weight: 25,
            grade: 1,
            updateMetadata: true,
            expectedTemplateUpdatedAt: '2000-01-01T00:00:00.000Z',
          },
        ],
      });
      expect(stale.status).toBe(409);
      expect(
        (
          await prisma.evaluationGrade.findFirstOrThrow({
            where: { academicEvaluationId: ev.id },
          })
        ).nota,
      ).toBe(3.5);
      const blank = await f.grade(tenantA.estudiante.id, tenantA.subject.id, {
        evaluations: [{ title: 'Nombre actualizado', grade: null }],
      });
      expect(blank.status).toBe(201);
      expect(
        (
          await prisma.evaluationGrade.findFirstOrThrow({
            where: { academicEvaluationId: ev.id },
          })
        ).nota,
      ).toBe(3.5);
      const audits = await prisma.auditLog.findMany({
        where: {
          tableName: 'AcademicEvaluation',
          recordId: String(ev.id),
          id: { gt: auditStart },
        },
        orderBy: { id: 'asc' },
      });
      expect(audits.map((a) => a.action)).toEqual(['CREATE', 'UPDATE']);
      expect(audits[1].newValues).toMatchObject({
        titulo: 'Nombre actualizado',
      });
    });
    it('respeta la escala institucional en altas, ajustes y lecturas, sin mutar notas históricas', async () => {
      const f = await setup();
      const school = tenantA.institution.id;
      const student = tenantA.estudiante.id;
      const subject = tenantA.subject.id;
      await prisma.institutionGradingPolicy.create({
        data: {
          institutionId: school,
          gradeScaleMax: 4,
          passingThreshold: 2.5,
        },
      });
      const read = (path: string, token = tenantA.secretariaToken) =>
        request(app.getHttpServer())
          .get(path)
          .set('Authorization', `Bearer ${token}`);
      const groupPath = `/performance/groups/${tenantA.group.id}/students-academic?v=2`;
      const studentPath = `/performance/students/${student}/academic?v=2`;
      const write = (payload: object) => f.grade(student, subject, payload);
      const initial = await write({ parcial1: 4, finalOverride: 0 });
      expect(initial.status).toBe(201);
      expect(initial.body.final).toMatchObject({
        value: 0,
        override: 0,
        source: 'OVERRIDE',
      });
      const record = await prisma.studentAcademicRecord.findUniqueOrThrow({
        where: {
          studentId_academicOfferingId: {
            studentId: student,
            academicOfferingId: f.own.id,
          },
        },
      });
      const evaluation = await prisma.evaluationGrade.findFirstOrThrow({
        where: { academicEvaluation: { academicOfferingId: f.own.id } },
      });
      const audits = () =>
        prisma.auditLog.count({ where: { institutionId: school } });
      const before = await audits();
      for (const payload of [
        { parcial1: 4.1 },
        { evaluations: [{ title: 'Exceso', grade: 4.1 }] },
        { finalOverride: 4.1 },
      ]) {
        expect((await write(payload)).status).toBe(400);
      }
      expect(await audits()).toBe(before);
      expect(
        await prisma.studentAcademicRecord.findUniqueOrThrow({
          where: { id: record.id },
        }),
      ).toEqual(record);
      expect(
        await prisma.evaluationGrade.findUniqueOrThrow({
          where: { id: evaluation.id },
        }),
      ).toEqual(evaluation);
      expect((await read(groupPath)).body).toMatchObject({
        gradeScaleMax: 4,
        gradeInputMax: 4,
        stats: { passingThreshold: 2.5 },
      });
      expect(
        (await read(studentPath, tenantA.estudianteToken)).body.simulatorInputs,
      ).toMatchObject({ gradeScaleMax: 4, passingThreshold: 2.5 });

      // Only an explicitly invalid configuration is rejected. The other
      // institution's normal five-point scale and data are unaffected.
      for (const values of [
        { gradeScaleMax: 0, passingThreshold: 3 },
        { gradeScaleMax: 4, passingThreshold: 4.5 },
      ]) {
        await prisma.institutionGradingPolicy.update({
          where: { institutionId: school },
          data: values,
        });
        expect((await read(groupPath)).status).toBe(409);
        expect((await read(studentPath, tenantA.estudianteToken)).status).toBe(
          409,
        );
        expect(
          (await read(`/performance/groups/${tenantA.group.id}`)).status,
        ).toBe(409);
        expect((await write({ parcial1: 3 })).status).toBe(409);
      }
      expect(await audits()).toBe(before);
      expect(
        (
          await prisma.studentAcademicRecord.findUniqueOrThrow({
            where: { id: record.id },
          })
        ).notaFinal,
      ).toBe(0);
      expect(
        (
          await prisma.evaluationGrade.findUniqueOrThrow({
            where: { id: evaluation.id },
          })
        ).nota,
      ).toBe(4);
      expect(
        (
          await read(
            `/performance/groups/${tenantB.group.id}/students-academic?v=2`,
            tenantB.secretariaToken,
          )
        ).body.gradeInputMax,
      ).toBe(5);

      await prisma.institutionGradingPolicy.update({
        where: { institutionId: school },
        data: { gradeScaleMax: 4, passingThreshold: 2.5 },
      });
      // Simulate historical imported grades from an earlier six-point scale.
      // Saving attendance or observations alone must leave definitive,
      // provenance, final timestamp and original evaluations unchanged.
      const historical = await prisma.studentAcademicRecord.update({
        where: { id: record.id },
        data: {
          notaFinal: 4.8,
          finalSource: 'COMPUTED',
          finalOverride: null,
          finalUpdatedAt: new Date('2026-01-01'),
        },
      });
      const historicalGrade = await prisma.evaluationGrade.update({
        where: { id: evaluation.id },
        data: { nota: 4.6 },
      });
      const attendance = await write({
        evaluations: [],
        inasistenciasJustificadas: 2,
        observaciones: 'Seguimiento',
      });
      expect(attendance.status).toBe(201);
      expect(attendance.body.final).toMatchObject({
        value: 4.8,
        source: 'COMPUTED',
        override: null,
      });
      const saved = await prisma.studentAcademicRecord.findUniqueOrThrow({
        where: { id: record.id },
      });
      expect(saved).toMatchObject({
        notaFinal: historical.notaFinal,
        finalSource: historical.finalSource,
        finalOverride: historical.finalOverride,
        finalUpdatedAt: historical.finalUpdatedAt,
        inasistenciasJustificadas: 2,
      });
      expect(
        await prisma.evaluationGrade.findUniqueOrThrow({
          where: { id: evaluation.id },
        }),
      ).toEqual(historicalGrade);
      const beforeRecalc = await audits();
      expect((await write({ finalOverride: null })).status).toBe(409);
      expect(await audits()).toBe(beforeRecalc);
      expect(
        await prisma.studentAcademicRecord.findUniqueOrThrow({
          where: { id: record.id },
        }),
      ).toEqual(saved);
      const corrected = await write({
        evaluations: [
          {
            evaluationId: evaluation.academicEvaluationId,
            title: 'Parcial 1',
            updateMetadata: false,
            grade: 3.8,
          },
        ],
      });
      expect(corrected.status).toBe(201);
      expect(corrected.body.final).toMatchObject({
        value: 3.8,
        source: 'COMPUTED',
      });
      expect(corrected.body.record.inasistenciasJustificadas).toBe(2);

      // A larger stored scale remains valid for reading historical grades
      // but it does not extend the established 0–5 input DTO contract.
      await prisma.institutionGradingPolicy.update({
        where: { institutionId: school },
        data: { gradeScaleMax: 10, passingThreshold: 7 },
      });
      expect((await read(groupPath)).body).toMatchObject({
        gradeScaleMax: 10,
        gradeInputMax: 5,
      });
      expect((await write({ parcial1: 6 })).status).toBe(400);
    });

    it('conserva la nota definitiva manual y las ausencias cuando se editan celdas sueltas', async () => {
      const f = await setup();
      await prisma.institutionGradingPolicy.upsert({
        where: { institutionId: tenantA.institution.id },
        update: { allowFinalOverride: true },
        create: {
          institutionId: tenantA.institution.id,
          allowFinalOverride: true,
        },
      });
      const first = await f.grade(tenantA.estudiante.id, tenantA.subject.id, {
        parcial1: 3.8,
        finalOverride: 4.6,
        inasistenciasJustificadas: 2,
      });
      expect(first.status).toBe(201);
      expect(first.body.final).toMatchObject({
        value: 4.6,
        source: 'OVERRIDE',
        override: 4.6,
      });
      const later = await f.grade(tenantA.estudiante.id, tenantA.subject.id, {
        parcial1: 4.0,
      });
      expect(later.status).toBe(201);
      expect(later.body.final).toMatchObject({
        value: 4.6,
        source: 'OVERRIDE',
        override: 4.6,
      });
      expect(later.body.record.inasistenciasJustificadas).toBe(2);
      const cleared = await f.grade(tenantA.estudiante.id, tenantA.subject.id, {
        finalOverride: null,
      });
      expect(cleared.status).toBe(201);
      expect(cleared.body.final).toMatchObject({
        value: 4,
        source: 'COMPUTED',
        override: null,
      });
      expect(cleared.body.record.inasistenciasJustificadas).toBe(2);
    });
    it('el superadministrador de plataforma no modifica evaluaciones ni consulta notas individuales', async () => {
      const f = await setup();
      const admin = await prisma.user.create({
        data: {
          role: 'SUPER_ADMIN',
          nombres: 'Plataforma',
          apellidos: 'Sintético',
          email: 'platform-eval@test.edu',
          password: HASHED_PASSWORD,
        },
      });
      const login = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: admin.email, password: TEST_PASSWORD });
      expect(login.status).toBe(201);
      const token = login.body.access_token;
      expect(
        (await f.create(f.own.id, { titulo: 'No autorizado' }, token)).status,
      ).toBe(403);
      expect(
        (
          await request(app.getHttpServer())
            .get(`/performance/students/${tenantA.estudiante.id}/academic?v=2`)
            .set('Authorization', `Bearer ${token}`)
        ).status,
      ).toBe(403);
    });
    it('valida el DTO de evaluaciones antes de escribir', async () => {
      const f = await setup();
      const payloads = [
        { titulo: '', orden: 1 },
        { titulo: 'Peso', porcentaje: 120, orden: 1 },
        { titulo: 'Tipo', tipo: 'NO_VALIDO', orden: 1 },
        { titulo: 'Orden', orden: -1 },
        { titulo: 'Inyección', orden: 1, academicOfferingId: f.other.id },
      ];
      for (const payload of payloads)
        expect((await f.create(f.own.id, payload)).status).toBe(400);
      expect(
        await prisma.academicEvaluation.count({
          where: { academicOfferingId: f.own.id },
        }),
      ).toBe(0);
    });
  });

  describe('Asignaciones académicas: integridad y sincronización', () => {
    async function adminToken() {
      const admin = await prisma.user.create({
        data: {
          role: 'SUPER_ADMIN',
          nombres: 'Plataforma',
          apellidos: 'Sintética',
          email: 'assignment-admin@test.edu',
          password: HASHED_PASSWORD,
        },
      });
      const login = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: admin.email, password: TEST_PASSWORD });
      expect(login.status).toBe(201);
      return login.body.access_token as string;
    }
    const assign = (groupId: number, subjectId: number, token: string) =>
      request(app.getHttpServer())
        .post('/academic/group-subjects')
        .set('Authorization', `Bearer ${token}`)
        .send({ groupId, subjectId });
    const teacher = (
      teacherId: number,
      groupId: number,
      subjectId: number,
      token: string,
    ) =>
      request(app.getHttpServer())
        .post('/academic/teachers/assign')
        .set('Authorization', `Bearer ${token}`)
        .send({ teacherId, groupId, subjectId });
    const removeSubject = (id: number, token: string) =>
      request(app.getHttpServer())
        .delete(`/academic/group-subjects/${id}`)
        .set('Authorization', `Bearer ${token}`);
    const removeTeacher = (id: number, token: string) =>
      request(app.getHttpServer())
        .delete(`/academic/teachers/assignments/${id}`)
        .set('Authorization', `Bearer ${token}`);
    const newSubject = () =>
      prisma.subject.create({
        data: {
          institutionId: tenantA.institution.id,
          nombre: 'Materia nueva sintética',
        },
      });
    it('impide incluso a Super Admin vincular materias de colegios diferentes', async () => {
      const token = await adminToken();
      expect(
        (await assign(tenantA.group.id, tenantB.subject.id, token)).status,
      ).toBe(403);
      expect(
        await prisma.groupSubject.count({
          where: { groupId: tenantA.group.id, subjectId: tenantB.subject.id },
        }),
      ).toBe(0);
      expect(
        await prisma.academicOffering.count({
          where: { groupId: tenantA.group.id, subjectId: tenantB.subject.id },
        }),
      ).toBe(0);
    });
    it('platform configura currículo; Secretaría asigna docente dentro de su período', async () => {
      const token = await adminToken();
      await prisma.academicPeriod.update({
        where: { id: tenantB.period.id },
        data: { createdAt: new Date('2040-01-01') },
      });
      const subject = await newSubject();
      const link = await assign(tenantA.group.id, subject.id, token);
      expect(link.status).toBe(201);
      expect(link.body.academicPeriodId).toBe(tenantA.period.id);
      expect(
        (
          await teacher(
            tenantA.profesor.id,
            tenantA.group.id,
            subject.id,
            token,
          )
        ).status,
      ).toBe(403);
      const teaching = await teacher(
        tenantA.profesor.id,
        tenantA.group.id,
        subject.id,
        tenantA.secretariaToken,
      );
      expect(teaching.status).toBe(201);
      const offer = await prisma.academicOffering.findUniqueOrThrow({
        where: { id: teaching.body.academicOfferingId },
      });
      expect(offer.academicPeriodId).toBe(tenantA.period.id);
      expect(offer.groupSubjectId).toBe(link.body.id);
      expect(
        await prisma.teacherOfferingAssignment.count({
          where: {
            teacherId: tenantA.profesor.id,
            academicOfferingId: offer.id,
          },
        }),
      ).toBe(1);
      expect(
        await prisma.academicOffering.count({
          where: {
            groupId: tenantA.group.id,
            subjectId: subject.id,
            academicPeriodId: tenantB.period.id,
          },
        }),
      ).toBe(0);
    });
    it('revierte relación grupo-materia si falla la oferta', async () => {
      const subject = await newSubject();
      await prisma.$executeRawUnsafe(
        `CREATE FUNCTION rec29_fail_offering() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic offering failure'; END $$`,
      );
      await prisma.$executeRawUnsafe(
        `CREATE TRIGGER rec29_fail_offering BEFORE INSERT ON "AcademicOffering" FOR EACH ROW EXECUTE FUNCTION rec29_fail_offering()`,
      );
      try {
        expect(
          (await assign(tenantA.group.id, subject.id, tenantA.secretariaToken))
            .status,
        ).toBe(500);
        expect(
          await prisma.groupSubject.count({
            where: { groupId: tenantA.group.id, subjectId: subject.id },
          }),
        ).toBe(0);
        expect(
          await prisma.academicOffering.count({
            where: { groupId: tenantA.group.id, subjectId: subject.id },
          }),
        ).toBe(0);
      } finally {
        await prisma.$executeRawUnsafe(
          'DROP TRIGGER rec29_fail_offering ON "AcademicOffering"',
        );
        await prisma.$executeRawUnsafe('DROP FUNCTION rec29_fail_offering()');
      }
    });
    it('revierte docente, curriculum y oferta si falla sincronización canónica', async () => {
      const subject = await newSubject();
      await prisma.$executeRawUnsafe(
        `CREATE FUNCTION rec29_fail_mirror() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic mirror failure'; END $$`,
      );
      await prisma.$executeRawUnsafe(
        `CREATE TRIGGER rec29_fail_mirror BEFORE INSERT ON "TeacherOfferingAssignment" FOR EACH ROW EXECUTE FUNCTION rec29_fail_mirror()`,
      );
      try {
        expect(
          (
            await teacher(
              tenantA.profesor.id,
              tenantA.group.id,
              subject.id,
              tenantA.secretariaToken,
            )
          ).status,
        ).toBe(500);
        expect(
          await prisma.teacherAssignment.count({
            where: {
              teacherId: tenantA.profesor.id,
              groupId: tenantA.group.id,
              subjectId: subject.id,
            },
          }),
        ).toBe(0);
        expect(
          await prisma.groupSubject.count({
            where: { groupId: tenantA.group.id, subjectId: subject.id },
          }),
        ).toBe(0);
        expect(
          await prisma.academicOffering.count({
            where: { groupId: tenantA.group.id, subjectId: subject.id },
          }),
        ).toBe(0);
      } finally {
        await prisma.$executeRawUnsafe(
          'DROP TRIGGER rec29_fail_mirror ON "TeacherOfferingAssignment"',
        );
        await prisma.$executeRawUnsafe('DROP FUNCTION rec29_fail_mirror()');
      }
    });
    it('retira materia y permisos operativos sin borrar oferta ni notas', async () => {
      const subject = await newSubject();
      const link = await assign(
        tenantA.group.id,
        subject.id,
        tenantA.secretariaToken,
      );
      expect(link.status).toBe(201);
      const teaching = await teacher(
        tenantA.profesor.id,
        tenantA.group.id,
        subject.id,
        tenantA.secretariaToken,
      );
      expect(teaching.status).toBe(201);
      const offerId = teaching.body.academicOfferingId as number;
      const note = await prisma.studentAcademicRecord.create({
        data: {
          studentId: tenantA.estudiante.id,
          groupId: tenantA.group.id,
          subjectId: subject.id,
          academicOfferingId: offerId,
          notaFinal: 4,
        },
      });
      expect(
        (await removeSubject(link.body.id, tenantA.secretariaToken)).status,
      ).toBe(200);
      expect(
        (
          await prisma.groupSubject.findUniqueOrThrow({
            where: { id: link.body.id },
          })
        ).isActive,
      ).toBe(false);
      expect(
        (
          await prisma.academicOffering.findUniqueOrThrow({
            where: { id: offerId },
          })
        ).isActive,
      ).toBe(false);
      expect(
        await prisma.teacherAssignment.count({
          where: { groupId: tenantA.group.id, subjectId: subject.id },
        }),
      ).toBe(0);
      expect(
        await prisma.teacherOfferingAssignment.count({
          where: { academicOfferingId: offerId },
        }),
      ).toBe(0);
      expect(
        await prisma.studentAcademicRecord.findUnique({
          where: { id: note.id },
        }),
      ).toEqual(note);
      const list = await request(app.getHttpServer())
        .get(`/academic/groups/${tenantA.group.id}/subjects`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      expect(list.status).toBe(200);
      expect(
        list.body.some(
          (x: { subjectId: number }) => x.subjectId === subject.id,
        ),
      ).toBe(false);
      expect(
        (
          await teacher(
            tenantA.profesor.id,
            tenantA.group.id,
            subject.id,
            tenantA.secretariaToken,
          )
        ).status,
      ).toBe(409);
      const restored = await assign(
        tenantA.group.id,
        subject.id,
        tenantA.secretariaToken,
      );
      expect(restored.status).toBe(201);
      expect(restored.body.id).toBe(link.body.id);
      expect(restored.body.academicOfferingId).toBe(offerId);
      expect(
        await prisma.studentAcademicRecord.findUnique({
          where: { id: note.id },
        }),
      ).toEqual(note);
      expect(
        await prisma.teacherAssignment.count({
          where: { groupId: tenantA.group.id, subjectId: subject.id },
        }),
      ).toBe(0);
    });
    it('retira espejo operativo aunque puntero legacy apunte a oferta de período cerrado', async () => {
      const subject = await newSubject();
      const link = await assign(
        tenantA.group.id,
        subject.id,
        tenantA.secretariaToken,
      );
      const teaching = await teacher(
        tenantA.profesor.id,
        tenantA.group.id,
        subject.id,
        tenantA.secretariaToken,
      );
      const activeId = teaching.body.academicOfferingId as number;
      const oldPeriod = await prisma.academicPeriod.create({
        data: {
          institutionId: tenantA.institution.id,
          nombre: 'Anterior',
          codigo: 'anterior',
          estado: 'CLOSED',
          fechaInicio: new Date('2025-01-01'),
          fechaFin: new Date('2025-12-31'),
        },
      });
      const oldOffer = await prisma.academicOffering.create({
        data: {
          groupId: tenantA.group.id,
          subjectId: subject.id,
          academicPeriodId: oldPeriod.id,
          groupSubjectId: link.body.id,
        },
      });
      await prisma.teacherOfferingAssignment.create({
        data: {
          teacherId: tenantA.profesor.id,
          academicOfferingId: oldOffer.id,
        },
      });
      await prisma.teacherAssignment.update({
        where: { id: teaching.body.id },
        data: { academicOfferingId: oldOffer.id },
      });
      expect(
        (await removeTeacher(teaching.body.id, tenantA.secretariaToken)).status,
      ).toBe(200);
      expect(
        await prisma.teacherAssignment.findUnique({
          where: { id: teaching.body.id },
        }),
      ).toBeNull();
      expect(
        await prisma.teacherOfferingAssignment.count({
          where: {
            teacherId: tenantA.profesor.id,
            academicOfferingId: activeId,
          },
        }),
      ).toBe(0);
      expect(
        await prisma.teacherOfferingAssignment.count({
          where: {
            teacherId: tenantA.profesor.id,
            academicOfferingId: oldOffer.id,
          },
        }),
      ).toBe(1);
    });
    it('sin período activo configura currículo y docente sin usar el período ajeno', async () => {
      const token = await adminToken();
      await prisma.academicPeriod.update({
        where: { id: tenantA.period.id },
        data: { estado: 'CLOSED' },
      });
      const subject = await newSubject();
      const link = await assign(tenantA.group.id, subject.id, token);
      expect(link.status).toBe(201);
      expect(link.body.academicPeriodId).toBeNull();
      expect(
        (
          await teacher(
            tenantA.profesor.id,
            tenantA.group.id,
            subject.id,
            token,
          )
        ).status,
      ).toBe(403);
      const teaching = await teacher(
        tenantA.profesor.id,
        tenantA.group.id,
        subject.id,
        tenantA.secretariaToken,
      );
      expect(teaching.status).toBe(201);
      expect(teaching.body.academicOfferingId).toBeNull();
      expect(
        await prisma.academicOffering.count({
          where: { groupId: tenantA.group.id, subjectId: subject.id },
        }),
      ).toBe(0);
    });
    it('dos asignaciones simultáneas reutilizan currículo, oferta y espejo exactos', async () => {
      const subject = await newSubject();
      const results = await Promise.all([
        teacher(
          tenantA.profesor.id,
          tenantA.group.id,
          subject.id,
          tenantA.secretariaToken,
        ),
        teacher(
          tenantA.profesor.id,
          tenantA.group.id,
          subject.id,
          tenantA.secretariaToken,
        ),
      ]);
      expect(results.map((r) => r.status)).toEqual([201, 201]);
      expect(results[0].body.id).toBe(results[1].body.id);
      const context = { groupId: tenantA.group.id, subjectId: subject.id };
      expect(await prisma.groupSubject.count({ where: context })).toBe(1);
      expect(
        await prisma.academicOffering.count({
          where: { ...context, academicPeriodId: tenantA.period.id },
        }),
      ).toBe(1);
      expect(
        await prisma.teacherAssignment.count({
          where: { ...context, teacherId: tenantA.profesor.id },
        }),
      ).toBe(1);
      expect(
        await prisma.teacherOfferingAssignment.count({
          where: {
            teacherId: tenantA.profesor.id,
            academicOfferingId: results[0].body.academicOfferingId,
          },
        }),
      ).toBe(1);
    });
    it('serializa retiro de materia con guardado y conserva cualquier nota confirmada', async () => {
      const subject = await newSubject();
      const link = await assign(
        tenantA.group.id,
        subject.id,
        tenantA.secretariaToken,
      );
      const teaching = await teacher(
        tenantA.profesor.id,
        tenantA.group.id,
        subject.id,
        tenantA.secretariaToken,
      );
      const path = `/performance/groups/${tenantA.group.id}/students/${tenantA.estudiante.id}/subjects/${subject.id}/academic`;
      const [grade, removed] = await Promise.all([
        request(app.getHttpServer())
          .post(path)
          .set('Authorization', `Bearer ${tenantA.profesorToken}`)
          .send({
            parcial1: 4.2,
            expectedOfferingId: teaching.body.academicOfferingId,
          }),
        removeSubject(link.body.id, tenantA.secretariaToken),
      ]);
      expect(removed.status).toBe(200);
      const records = await prisma.studentAcademicRecord.findMany({
        where: { academicOfferingId: teaching.body.academicOfferingId },
      });
      if (grade.status === 201) {
        expect(records).toHaveLength(1);
        expect(records[0].notaFinal).toBe(4.2);
      } else {
        expect([400, 403, 404, 409]).toContain(grade.status);
        expect(records).toHaveLength(0);
      }
      expect(
        (
          await prisma.academicOffering.findUniqueOrThrow({
            where: { id: teaching.body.academicOfferingId },
          })
        ).isActive,
      ).toBe(false);
      expect(
        (
          await request(app.getHttpServer())
            .post(path)
            .set('Authorization', `Bearer ${tenantA.profesorToken}`)
            .send({ parcial1: 1 })
        ).status,
      ).toBe(403);
    });
    it('valida IDs enteros positivos y no acepta propiedades ajenas', async () => {
      const route = (path: string, data: object) =>
        request(app.getHttpServer())
          .post(path)
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
          .send(data);
      for (const data of [
        { groupId: 0, subjectId: tenantA.subject.id },
        { groupId: '1', subjectId: tenantA.subject.id },
        {
          groupId: tenantA.group.id,
          subjectId: tenantA.subject.id,
          unexpected: true,
        },
      ]) {
        expect((await route('/academic/group-subjects', data)).status).toBe(
          400,
        );
      }
      expect(
        (
          await route('/academic/teachers/assign', {
            teacherId: tenantA.profesor.id,
            groupId: tenantA.group.id,
            subjectId: tenantA.subject.id,
            unexpected: true,
          })
        ).status,
      ).toBe(400);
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
      await prisma.groupSubject.create({
        data: { groupId: tenantA.group.id, subjectId: tenantA.subject.id },
      });
      const res = await request(app.getHttpServer())
        .get('/materials/study')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`);
      expect(res.status).toBe(200);
      const titles = (res.body.data ?? res.body).map((m: any) => m.title);
      expect(titles).toContain(tenantA.material.title);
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
    it('P0 league signals exclude incoherent and deleted rows while preserving coherent history', async () => {
      const a = tenantA;
      const b = tenantB;
      const school = a.institution.id;
      const groupId = a.group.id;
      const base = {
        groupId,
        subjectId: a.subject.id,
        teacherId: a.profesor.id,
      };
      const recovery = { ...base, studentId: a.estudiante.id };
      const archived = await prisma.user.create({
        data: {
          institutionId: school,
          nombres: 'Archived',
          apellidos: 'Teacher',
          email: `league-archived-${school}@test.edu`,
          password: HASHED_PASSWORD,
          role: 'PROFESOR',
          deletedAt: new Date(),
        },
      });
      const transferredTeacher = await prisma.user.create({
        data: {
          institutionId: school,
          nombres: 'Transferred',
          apellidos: 'Teacher',
          email: `league-teacher-${school}@test.edu`,
          password: HASHED_PASSWORD,
          role: 'PROFESOR',
        },
      });
      const transferredStudent = await prisma.user.create({
        data: {
          institutionId: school,
          nombres: 'Transferred',
          apellidos: 'Student',
          email: `league-student-${school}@test.edu`,
          password: HASHED_PASSWORD,
          role: 'ESTUDIANTE',
        },
      });
      const retired = await prisma.subject.create({
        data: {
          institutionId: school,
          nombre: 'Retired league subject',
          deletedAt: new Date(),
        },
      });
      const offering = await prisma.academicOffering.findFirstOrThrow({
        where: { groupId, subjectId: a.subject.id },
      });
      const record = await prisma.studentAcademicRecord.create({
        data: {
          groupId,
          subjectId: a.subject.id,
          studentId: a.estudiante.id,
          academicOfferingId: offering.id,
          notaFinal: 4,
        },
      });
      await prisma.studyMaterial.create({
        data: {
          ...base,
          teacherId: archived.id,
          title: 'Valid archived author',
        },
      });
      await prisma.syllabus.create({
        data: {
          ...base,
          teacherId: archived.id,
          title: 'Valid active syllabus',
          status: 'ACTIVO',
        },
      });
      // A retired subject and archived author remain coherent recovery history.
      await prisma.recoveryRequest.create({
        data: {
          ...recovery,
          teacherId: archived.id,
          subjectId: retired.id,
          status: 'COMPLETED',
          reason: 'Valid historical recovery',
        },
      });
      const read = (id: number, token: string) =>
        request(app!.getHttpServer())
          .get(`/performance/groups/${id}`)
          .set('Authorization', `Bearer ${token}`);
      const before = await read(groupId, a.secretariaToken);
      expect(before.status).toBe(200);
      const signals = {
        recoveryCompletionRate: 50,
        resourcesPerSubject: 2,
        activeSyllabusRate: 100,
      };
      expect(before.body.derivedSignals).toEqual(signals);
      expect(before.body.promedioGeneral).toBe(4);

      const materials = await Promise.all([
        prisma.studyMaterial.create({
          data: { ...base, subjectId: b.subject.id, title: 'Foreign subject' },
        }),
        prisma.studyMaterial.create({
          data: { ...base, subjectId: retired.id, title: 'Retired subject' },
        }),
        prisma.studyMaterial.create({
          data: {
            ...base,
            teacherId: transferredTeacher.id,
            title: 'Transferred author',
          },
        }),
        prisma.studyMaterial.create({
          data: { ...base, title: 'Deleted material', deletedAt: new Date() },
        }),
      ]);
      const syllabi = await Promise.all([
        prisma.syllabus.create({
          data: {
            ...base,
            subjectId: b.subject.id,
            title: 'Foreign subject',
            status: 'ACTIVO',
          },
        }),
        prisma.syllabus.create({
          data: {
            ...base,
            subjectId: retired.id,
            title: 'Retired subject',
            status: 'ACTIVO',
          },
        }),
        prisma.syllabus.create({
          data: {
            ...base,
            teacherId: transferredTeacher.id,
            title: 'Transferred author',
            status: 'ACTIVO',
          },
        }),
        prisma.syllabus.create({
          data: { ...base, title: 'Draft', status: 'BORRADOR' },
        }),
        prisma.syllabus.create({
          data: { ...base, title: 'Archived', status: 'ARCHIVADO' },
        }),
      ]);
      const requests = await Promise.all([
        prisma.recoveryRequest.create({
          data: {
            ...recovery,
            subjectId: b.subject.id,
            reason: 'Foreign subject',
            status: 'COMPLETED',
          },
        }),
        prisma.recoveryRequest.create({
          data: {
            ...recovery,
            teacherId: transferredTeacher.id,
            reason: 'Transferred teacher',
            status: 'COMPLETED',
          },
        }),
        prisma.recoveryRequest.create({
          data: {
            ...recovery,
            studentId: transferredStudent.id,
            reason: 'Transferred student',
            status: 'COMPLETED',
          },
        }),
        prisma.recoveryRequest.create({
          data: {
            ...recovery,
            reason: 'Deleted recovery',
            status: 'COMPLETED',
            deletedAt: new Date(),
          },
        }),
      ]);
      // Existing triggers reject directly mismatched participants. Model a
      // subsequent transfer without disabling any database protections.
      await prisma.user.updateMany({
        where: { id: { in: [transferredTeacher.id, transferredStudent.id] } },
        data: { institutionId: b.institution.id },
      });
      const after = await read(groupId, a.secretariaToken);
      expect(after.status).toBe(200);
      expect(after.body.derivedSignals).toEqual(signals);
      expect(after.body).toMatchObject({
        promedioGeneral: before.body.promedioGeneral,
        leagueScore: before.body.leagueScore,
        scoreBreakdown: before.body.scoreBreakdown,
        tendenciaGeneral: before.body.tendenciaGeneral,
      });
      const rank = await request(app!.getHttpServer())
        .get(`/performance/grades/${a.grade.id}/ranking`)
        .set('Authorization', `Bearer ${a.secretariaToken}`);
      expect(rank.status).toBe(200);
      expect(rank.body).toEqual([
        expect.objectContaining({
          groupId,
          score: before.body.leagueScore,
          derivedSignals: signals,
        }),
      ]);

      const empty = await prisma.group.create({
        data: {
          institutionId: school,
          gradeId: a.grade.id,
          nombre: 'Empty league group',
        },
      });
      const emptyResult = await read(empty.id, a.secretariaToken);
      expect(emptyResult.status).toBe(200);
      expect(emptyResult.body.derivedSignals).toEqual({
        recoveryCompletionRate: null,
        resourcesPerSubject: 0,
        activeSyllabusRate: 0,
      });
      const other = await read(b.group.id, b.secretariaToken);
      expect(other.status).toBe(200);
      expect(other.body.derivedSignals).toEqual({
        recoveryCompletionRate: 0,
        resourcesPerSubject: 1,
        activeSyllabusRate: 0,
      });
      expect(
        await prisma.studentAcademicRecord.findUnique({
          where: { id: record.id },
        }),
      ).toEqual(record);
      for (const row of materials) {
        expect(
          await prisma.studyMaterial.findUnique({ where: { id: row.id } }),
        ).toEqual(row);
      }
      for (const row of syllabi) {
        expect(
          await prisma.syllabus.findUnique({ where: { id: row.id } }),
        ).toEqual(row);
      }
      for (const row of requests) {
        expect(
          await prisma.recoveryRequest.findUnique({ where: { id: row.id } }),
        ).toEqual(row);
      }
    });

    it('GET /performance/groups/:groupId de grupo B → 403/404', async () => {
      const res = await request(app.getHttpServer())
        .get(`/performance/groups/${tenantB.group.id}`)
        .set('Authorization', `Bearer ${tenantA.profesorToken}`);
      expect([403, 404]).toContain(res.status);
    });
  });

  // ─── COMMUNICATION ────────────────────────────────────────────────
  describe('Feedback tenant history', () => {
    it('T-016 feedback edits roll back both lists and header on child or root failure, and reject incoherent history', async () => {
      const a = tenantA;
      const b = tenantB;
      const school = a.institution.id;
      await prisma.groupSubject.create({
        data: {
          groupId: a.group.id,
          subjectId: a.subject.id,
          academicPeriodId: a.period.id,
        },
      });
      const base = {
        teacherId: a.profesor.id,
        studentId: a.estudiante.id,
        groupId: a.group.id,
        subjectId: a.subject.id,
        title: 'Original feedback',
        content: 'Original content',
        feedbackStrengths: { create: [{ texto: 'Old strength', orden: 0 }] },
        feedbackImprovements: {
          create: [{ texto: 'Old improvement', orden: 0 }],
        },
      };
      const created = await prisma.feedback.create({ data: base });
      const read = (id: number) =>
        prisma.feedback.findUniqueOrThrow({
          where: { id },
          include: {
            feedbackStrengths: { orderBy: { orden: 'asc' } },
            feedbackImprovements: { orderBy: { orden: 'asc' } },
          },
        });
      const notifyCount = () =>
        prisma.notification.count({
          where: { userId: a.estudiante.id, type: 'FEEDBACK' },
        });
      const patch = (id: number, data: object, token = a.profesorToken) =>
        request(app!.getHttpServer())
          .patch(`/communication/feedback/${id}`)
          .set('Authorization', `Bearer ${token}`)
          .send(data);
      const before = await read(created.id);
      const notices = await notifyCount();
      await prisma.$executeRaw`CREATE FUNCTION rec72_fail_feedback_child() RETURNS trigger AS $$
        BEGIN IF NEW.texto = 'C72 synthetic child failure' THEN RAISE EXCEPTION 'synthetic child write failure'; END IF; RETURN NEW; END;
        $$ LANGUAGE plpgsql`;
      try {
        await prisma.$executeRaw`CREATE TRIGGER rec72_fail_feedback_child BEFORE INSERT ON "FeedbackImprovement"
          FOR EACH ROW EXECUTE FUNCTION rec72_fail_feedback_child()`;
        const failedChild = await patch(created.id, {
          title: 'Not persisted after child failure',
          strengths: { items: ['Changed strength'] },
          improvements: { items: ['C72 synthetic child failure'] },
        });
        expect(failedChild.status).toBe(500);
        expect(await read(created.id)).toEqual(before);
        expect(await notifyCount()).toBe(notices);
      } finally {
        await prisma.$executeRaw`DROP TRIGGER IF EXISTS rec72_fail_feedback_child ON "FeedbackImprovement"`;
        await prisma.$executeRaw`DROP FUNCTION IF EXISTS rec72_fail_feedback_child()`;
      }
      await prisma.$executeRaw`CREATE FUNCTION rec72_fail_feedback_root() RETURNS trigger AS $$
        BEGIN IF NEW.title = 'C72 synthetic root failure' THEN RAISE EXCEPTION 'synthetic root write failure'; END IF; RETURN NEW; END;
        $$ LANGUAGE plpgsql`;
      try {
        await prisma.$executeRaw`CREATE TRIGGER rec72_fail_feedback_root BEFORE UPDATE ON "Feedback"
          FOR EACH ROW EXECUTE FUNCTION rec72_fail_feedback_root()`;
        const failedRoot = await patch(created.id, {
          title: 'C72 synthetic root failure',
          content: 'Not persisted',
          strengths: { items: ['Changed strength'] },
          improvements: { items: ['Changed improvement'] },
        });
        expect(failedRoot.status).toBe(500);
        expect(await read(created.id)).toEqual(before);
        expect(await notifyCount()).toBe(notices);
      } finally {
        await prisma.$executeRaw`DROP TRIGGER IF EXISTS rec72_fail_feedback_root ON "Feedback"`;
        await prisma.$executeRaw`DROP FUNCTION IF EXISTS rec72_fail_feedback_root()`;
      }

      const movedStudent = await prisma.user.create({
        data: {
          institutionId: school,
          nombres: 'Transferred',
          apellidos: 'Feedback',
          email: `feedback-edit-transfer-${school}@test.edu`,
          password: HASHED_PASSWORD,
          role: 'ESTUDIANTE',
        },
      });
      const stale = await prisma.feedback.create({
        data: {
          ...base,
          studentId: movedStudent.id,
          title: 'Historical cross-school after transfer',
        },
      });
      const staleBefore = await read(stale.id);
      await prisma.user.update({
        where: { id: movedStudent.id },
        data: { institutionId: b.institution.id },
      });
      const movedCount = () =>
        prisma.notification.count({
          where: { userId: movedStudent.id, type: 'FEEDBACK' },
        });
      const movedNotices = await movedCount();
      expect(
        (await patch(stale.id, { strengths: { items: [] }, title: 'Denied' }))
          .status,
      ).toBe(403);
      expect(await read(stale.id)).toEqual(staleBefore);
      expect(await movedCount()).toBe(movedNotices);
      expect(
        (await patch(created.id, { strengths: { items: [] } }, b.profesorToken))
          .status,
      ).toBe(403);
      expect(await read(created.id)).toEqual(before);
      expect((await patch(2147483647, { title: 'Missing' })).status).toBe(404);
      const success = await patch(created.id, {
        title: 'Successful edit',
        strengths: { items: ['First', 'Second'] },
        improvements: { items: ['Improvement A', 'Improvement B'] },
      });
      expect(success.status).toBe(200);
      expect(success.body).toMatchObject({
        title: 'Successful edit',
        strengths: { items: ['First', 'Second'] },
        improvements: { items: ['Improvement A', 'Improvement B'] },
      });
      const after = await read(created.id);
      expect(
        after.feedbackStrengths.map(({ texto, orden }) => [texto, orden]),
      ).toEqual([
        ['First', 0],
        ['Second', 1],
      ]);
      expect(
        after.feedbackImprovements.map(({ texto, orden }) => [texto, orden]),
      ).toEqual([
        ['Improvement A', 0],
        ['Improvement B', 1],
      ]);
      expect(await notifyCount()).toBe(notices + 1);
      const clear = await patch(created.id, { improvements: { items: [] } });
      expect(clear.status).toBe(200);
      expect(clear.body).toMatchObject({
        strengths: { items: ['First', 'Second'] },
        improvements: { items: [] },
      });
      const cleared = await read(created.id);
      expect(cleared.feedbackStrengths).toEqual(after.feedbackStrengths);
      expect(cleared.feedbackImprovements).toEqual([]);
      expect(await notifyCount()).toBe(notices + 2);
      await prisma.groupSubject.updateMany({
        where: { groupId: a.group.id, subjectId: a.subject.id },
        data: { isActive: false },
      });
      expect(
        (await patch(created.id, { strengths: { items: [] } })).status,
      ).toBe(403);
      expect(await read(created.id)).toEqual(cleared);
      expect(await notifyCount()).toBe(notices + 2);
    });

    it('P0 rows and page totals exclude incoherent references and preserve same-school history', async () => {
      const a = tenantA;
      const b = tenantB;
      const school = a.institution.id;
      await prisma.groupSubject.create({
        data: {
          groupId: a.group.id,
          subjectId: a.subject.id,
          academicPeriodId: a.period.id,
        },
      });
      const retired = await prisma.subject.create({
        data: {
          institutionId: school,
          nombre: 'Retired feedback subject',
          deletedAt: new Date(),
        },
      });
      const oldGroup = await prisma.group.create({
        data: {
          institutionId: school,
          gradeId: a.grade.id,
          nombre: 'Historical feedback group',
        },
      });
      const invalidGroup = await prisma.group.create({
        data: {
          institutionId: school,
          gradeId: b.grade.id,
          nombre: 'Foreign grade feedback group',
        },
      });
      const user = (
        label: string,
        role: 'PROFESOR' | 'ESTUDIANTE',
        archived = false,
      ) =>
        prisma.user.create({
          data: {
            institutionId: school,
            nombres: 'Fixture',
            apellidos: label,
            email: `feedback-${label}-${school}@test.edu`,
            password: HASHED_PASSWORD,
            role,
            deletedAt: archived ? new Date() : null,
          },
        });
      const archivedTeacher = await user('archived-teacher', 'PROFESOR', true);
      const archivedStudent = await user(
        'archived-student',
        'ESTUDIANTE',
        true,
      );
      const movedTeacher = await user('moved-teacher', 'PROFESOR');
      const movedStudent = await user('moved-student', 'ESTUDIANTE');
      const base = {
        teacherId: a.profesor.id,
        studentId: a.estudiante.id,
        groupId: a.group.id,
        subjectId: a.subject.id,
        content: 'Synthetic feedback',
        createdAt: new Date('2026-10-01T12:00:00Z'),
      };
      const valid = await prisma.feedback.create({
        data: {
          ...base,
          title: 'Current observation',
          feedbackStrengths: {
            create: [{ texto: 'Valid strength', orden: 0 }],
          },
          feedbackImprovements: {
            create: [{ texto: 'Valid improvement', orden: 0 }],
          },
        },
      });
      const general = await prisma.feedback.create({
        data: { ...base, subjectId: null, title: 'General observation' },
      });
      const retiredHistory = await prisma.feedback.create({
        data: {
          ...base,
          subjectId: retired.id,
          teacherId: archivedTeacher.id,
          title: 'Retired subject history',
        },
      });
      const archivedHistory = await prisma.feedback.create({
        data: {
          ...base,
          studentId: archivedStudent.id,
          teacherId: archivedTeacher.id,
          title: 'Archived participants',
        },
      });
      const formerGroup = await prisma.feedback.create({
        data: {
          ...base,
          groupId: oldGroup.id,
          title: 'Former group observation',
        },
      });
      const invalid = await Promise.all([
        prisma.feedback.create({
          data: { ...base, subjectId: b.subject.id, title: 'Foreign subject' },
        }),
        prisma.feedback.create({
          data: { ...base, groupId: invalidGroup.id, title: 'Foreign grade' },
        }),
        prisma.feedback.create({
          data: {
            ...base,
            teacherId: movedTeacher.id,
            title: 'Teacher transferred',
          },
        }),
        prisma.feedback.create({
          data: {
            ...base,
            studentId: movedStudent.id,
            title: 'Student transferred',
          },
        }),
      ]);
      // Leave the existing trigger enabled; transfers after creation can
      // make an otherwise valid historic FK tuple incoherent.
      await prisma.user.updateMany({
        where: { id: { in: [movedTeacher.id, movedStudent.id] } },
        data: { institutionId: b.institution.id },
      });
      const foreign = await prisma.feedback.create({
        data: {
          ...base,
          groupId: b.group.id,
          subjectId: b.subject.id,
          studentId: b.estudiante.id,
          teacherId: b.profesor.id,
          title: 'School B observation',
        },
      });
      const read = (
        kind: 'group' | 'student',
        id: number,
        token: string,
        page = 1,
        limit = 20,
      ) =>
        request(app!.getHttpServer())
          .get(
            `/communication/feedback/${kind}/${id}?page=${page}&limit=${limit}`,
          )
          .set('Authorization', `Bearer ${token}`);
      const check = async (
        kind: 'group' | 'student',
        id: number,
        token: string,
        expected: number[],
      ) => {
        const all = await read(kind, id, token);
        expect(all.status).toBe(200);
        expect(all.body.data.map((row: { id: number }) => row.id)).toEqual(
          expected,
        );
        expect(all.body.meta.total).toBe(expected.length);
        const first = await read(kind, id, token, 1, 2);
        const second = await read(kind, id, token, 2, 2);
        expect(first.status).toBe(200);
        expect(second.status).toBe(200);
        expect(first.body.meta).toEqual({
          total: expected.length,
          page: 1,
          limit: 2,
          totalPages: Math.ceil(expected.length / 2),
        });
        expect(second.body.meta.total).toBe(expected.length);
        expect(first.body.data.map((row: { id: number }) => row.id)).toEqual(
          expected.slice(0, 2),
        );
        expect(second.body.data.map((row: { id: number }) => row.id)).toEqual(
          expected.slice(2, 4),
        );
        return all.body.data as Array<{
          id: number;
          strengths?: { items: string[] };
          improvements?: { items: string[] };
        }>;
      };
      const groupRows = [
        archivedHistory.id,
        retiredHistory.id,
        general.id,
        valid.id,
      ];
      const studentRows = [
        formerGroup.id,
        retiredHistory.id,
        general.id,
        valid.id,
      ];
      const groupResult = await check(
        'group',
        a.group.id,
        a.secretariaToken,
        groupRows,
      );
      expect(groupResult.find((row) => row.id === valid.id)).toMatchObject({
        strengths: { items: ['Valid strength'] },
        improvements: { items: ['Valid improvement'] },
      });
      await check('group', a.group.id, a.profesorToken, groupRows);
      await check('student', a.estudiante.id, a.secretariaToken, studentRows);
      await check('student', a.estudiante.id, a.estudianteToken, studentRows);
      await check('student', a.estudiante.id, a.profesorToken, [
        retiredHistory.id,
        general.id,
        valid.id,
      ]);
      await check('student', archivedStudent.id, a.secretariaToken, [
        archivedHistory.id,
      ]);
      await check('group', invalidGroup.id, a.secretariaToken, []);
      await check('student', movedStudent.id, a.secretariaToken, []);
      await check('group', b.group.id, b.secretariaToken, [foreign.id]);
      await check('student', b.estudiante.id, b.estudianteToken, [foreign.id]);
      expect((await read('group', a.group.id, a.estudianteToken)).status).toBe(
        403,
      );
      expect(
        (await read('student', b.estudiante.id, a.estudianteToken)).status,
      ).toBe(403);
      expect((await read('group', b.group.id, a.profesorToken)).status).toBe(
        403,
      );
      await prisma.studentGroup.updateMany({
        where: { studentId: a.estudiante.id, groupId: a.group.id },
        data: { status: 'WITHDRAWN', endedAt: new Date() },
      });
      await check('student', a.estudiante.id, a.profesorToken, []);
      await check('student', a.estudiante.id, a.estudianteToken, studentRows);
      for (const row of [
        ...invalid,
        valid,
        general,
        retiredHistory,
        archivedHistory,
        formerGroup,
        foreign,
      ]) {
        expect(
          await prisma.feedback.findUnique({ where: { id: row.id } }),
        ).toEqual(row);
      }
    });
  });

  describe('Communication: Mensajes entre tenants bloqueados', () => {
    it('POST /communication/messages de A a usuario B → 400/403', async () => {
      await prisma.institution.update({
        where: { id: tenantA.institution.id },
        data: { freeMessagingEnabled: true },
      });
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
