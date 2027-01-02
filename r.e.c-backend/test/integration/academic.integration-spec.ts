import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';
import * as bcrypt from 'bcryptjs';
import { seedCatalogDependencies } from '../helpers/academic-catalog-fixture';

const TEST_PASSWORD = 'Test1234!';
const HASHED_PASSWORD = bcrypt.hashSync(TEST_PASSWORD, 10);

interface TenantFixture {
  institution: { id: number; publicId: string };
  secretaria: { id: number; email: string };
  profesor: { id: number; email: string };
  secretariaToken: string;
  profesorToken: string;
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

  const secretaria = await prisma.user.create({
    data: {
      institutionId: institution.id,
      nombres: 'Secretaria',
      apellidos: label,
      email: `secretaria.${label.toLowerCase()}.${runId}@test.edu`,
      password: HASHED_PASSWORD,
      role: 'SECRETARIA',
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

  const secretariaToken = await loginUser(app, secretaria.email);
  const profesorToken = await loginUser(app, profesor.email);

  return {
    institution,
    secretaria,
    profesor,
    secretariaToken,
    profesorToken,
  };
}

describe('Academic integration', () => {
  let app: INestApplication<App> | undefined;
  let tenantA: TenantFixture;
  let tenantB: TenantFixture;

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
    const runId = Date.now();
    tenantA = await buildTenant(app, 'A', runId);
    tenantB = await buildTenant(app, 'B', runId);
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('T015 institutional policy at period close', () => {
    it.each(['COMPETENCY', 'SIMPLE'] as const)(
      'keeps historical student grades stable after the policy changes (%s)',
      async (mode) => {
        const school = tenantA.institution.id;
        const token = tenantA.secretariaToken;
        const oldWeights = {
          COGNITIVE: 30,
          PROCEDURAL: 30,
          ATTITUDINAL: 30,
          SELF_EVAL: 5,
          CO_EVAL: 5,
        };
        const newWeights = {
          COGNITIVE: 60,
          PROCEDURAL: 10,
          ATTITUDINAL: 20,
          SELF_EVAL: 5,
          CO_EVAL: 5,
        };
        const changePolicy = (gradingMode: string, competencyWeights: object) =>
          request(app!.getHttpServer())
            .put('/academic/grading-policy')
            .set('Authorization', 'Bearer ' + token)
            .send({ gradingMode, competencyWeights });
        expect((await changePolicy(mode, oldWeights)).status).toBe(200);
        const grade = await prisma.grade.create({
          data: { institutionId: school, nombre: 'C80' },
        });
        const group = await prisma.group.create({
          data: { institutionId: school, gradeId: grade.id, nombre: 'T015' },
        });
        const subject = await prisma.subject.create({
          data: { institutionId: school, nombre: 'Materia T015' },
        });
        const period = await prisma.academicPeriod.create({
          data: {
            institutionId: school,
            nombre: 'P1',
            codigo: 'T015',
            estado: 'ACTIVE',
            fechaInicio: new Date('2027-01-01'),
            fechaFin: new Date('2027-06-30'),
          },
        });
        const link = await prisma.groupSubject.create({
          data: {
            groupId: group.id,
            subjectId: subject.id,
            academicPeriodId: period.id,
          },
        });
        const offering = await prisma.academicOffering.create({
          data: {
            groupId: group.id,
            subjectId: subject.id,
            academicPeriodId: period.id,
            groupSubjectId: link.id,
          },
        });
        await prisma.teacherAssignment.create({
          data: {
            teacherId: tenantA.profesor.id,
            groupId: group.id,
            subjectId: subject.id,
            academicOfferingId: offering.id,
          },
        });
        await prisma.teacherOfferingAssignment.create({
          data: {
            teacherId: tenantA.profesor.id,
            academicOfferingId: offering.id,
          },
        });
        const student = await prisma.user.create({
          data: {
            institutionId: school,
            nombres: 'Alumno',
            apellidos: 'Sintético',
            email: 't015-student@test.edu',
            password: HASHED_PASSWORD,
            role: 'ESTUDIANTE',
          },
        });
        const enrollment = await prisma.studentGroup.create({
          data: {
            studentId: student.id,
            groupId: group.id,
            academicPeriodId: period.id,
          },
        });
        const record = await prisma.studentAcademicRecord.create({
          data: {
            studentId: student.id,
            groupId: group.id,
            subjectId: subject.id,
            academicOfferingId: offering.id,
            notaFinal: null,
          },
        });
        const categories = [
          'COGNITIVE',
          'PROCEDURAL',
          'ATTITUDINAL',
          'SELF_EVAL',
          'CO_EVAL',
        ] as const;
        for (const [index, category] of categories.entries()) {
          const evaluation = await prisma.academicEvaluation.create({
            data: {
              academicOfferingId: offering.id,
              titulo: 'Eval ' + index,
              orden: index + 1,
              termSlot: 1,
              porcentaje: oldWeights[category],
              competencyCategory: category,
            },
          });
          await prisma.evaluationGrade.create({
            data: {
              academicEvaluationId: evaluation.id,
              studentGroupId: enrollment.id,
              nota: [5, 1, 3, 3, 3][index],
            },
          });
        }
        const read = () =>
          request(app!.getHttpServer())
            .get('/performance/students/' + student.id + '/academic?v=2')
            .set('Authorization', 'Bearer ' + token);
        const history = () =>
          request(app!.getHttpServer())
            .get(
              `/performance/groups/${group.id}/closed-periods/${period.id}/students-academic`,
            )
            .set('Authorization', 'Bearer ' + token);
        const operational = () =>
          request(app!.getHttpServer())
            .get(`/performance/groups/${group.id}/students-academic?v=2`)
            .set('Authorization', 'Bearer ' + token);
        expect((await history()).status).toBe(404);
        expect((await operational()).body.students[0].promedioGeneral).toBe(3);
        const before = await read();
        expect(before.status).toBe(200);
        expect(before.body.records[0].promedioMateria).toBe(3);
        expect(before.body.gradingPolicyStatus).toBe('CURRENT');
        expect((await changePolicy('COMPETENCY', newWeights)).status).toBe(200);
        expect((await read()).body.summary.promedioGeneral).toBe(4);
        expect((await changePolicy(mode, oldWeights)).status).toBe(200);
        expect(
          (
            await request(app!.getHttpServer())
              .put('/academic/periods/' + period.id + '/close')
              .set('Authorization', 'Bearer ' + token)
          ).status,
        ).toBe(200);
        const closed = await read();
        expect(closed.status).toBe(200);
        expect(closed.body.summary.promedioGeneral).toBe(3);
        expect(closed.body.gradingPolicyStatus).toBe('FROZEN');
        const groupClosed = await history();
        expect(groupClosed.status).toBe(200);
        expect(groupClosed.headers['cache-control']).toBe('no-store');
        expect(groupClosed.body).toMatchObject({
          readOnly: true,
          scope: 'RETAINED_GROUP',
          gradingPolicyStatus: 'FROZEN',
          academicPeriod: { id: period.id, estado: 'CLOSED' },
          gradingMode: mode,
          gradeScaleMax: 5,
          stats: {
            groupAverage: 3,
            passingThreshold: 3,
            approvedCount: 1,
            totalStudents: 1,
          },
        });
        expect(groupClosed.body.rectification).toEqual({
          status: 'SCHOOL_DISABLED',
          maxGrade: null,
        });
        expect(
          groupClosed.body.students[0].records[0].rectificationEligible,
        ).toBe(false);
        expect(groupClosed.body.gradeInputMax).toBeUndefined();
        expect(groupClosed.body.students[0].student.email).toBeUndefined();
        expect(groupClosed.body.students[0].records[0].promedioMateria).toBe(3);
        expect((await operational()).body.students).toEqual([]);
        const captured = (
          await prisma.academicPeriod.findUniqueOrThrow({
            where: { id: period.id },
          })
        ).closedGradingPolicy;
        expect(captured).toEqual({
          version: 1,
          status: 'FROZEN',
          gradingMode: mode,
          competencyWeights: oldWeights,
          gradeScaleMax: 5,
          passingThreshold: 3,
        });
        const audit = await prisma.auditLog.findFirstOrThrow({
          where: {
            institutionId: school,
            tableName: 'AcademicPeriod',
            recordId: String(period.id),
            action: 'UPDATE',
          },
          orderBy: { id: 'desc' },
        });
        expect(audit.newValues).toMatchObject({
          estado: 'CLOSED',
          closedGradingPolicy: captured,
        });
        // In SIMPLE mode, changing to COMPETENCY exposes mode drift too.
        expect((await changePolicy('COMPETENCY', newWeights)).status).toBe(200);
        const changed = await read();
        expect(changed.status).toBe(200);
        expect(changed.body.records[0].promedioMateria).toBe(3);
        expect(changed.body.summary.promedioGeneral).toBe(3);
        expect((await history()).body).toEqual(groupClosed.body);
        expect((await changePolicy(mode, oldWeights)).status).toBe(200);
        const restored = await read();
        expect(restored.body.summary.promedioGeneral).toBe(3);
        expect((await history()).body).toEqual(groupClosed.body);
        await prisma.studentAcademicRecord.update({
          where: { id: record.id },
          data: { notaFinal: 4, finalSource: 'OVERRIDE', finalOverride: 4 },
        });
        expect((await changePolicy('COMPETENCY', newWeights)).status).toBe(200);
        const manual = await read();
        expect(manual.body.records[0]).toMatchObject({
          notaFinal: 4,
          promedioMateria: 3,
        });
        expect(manual.body.summary.promedioGeneral).toBe(4);
        expect((await history()).body.students[0]).toMatchObject({
          promedioGeneral: 4,
          records: [{ notaFinal: 4, promedioMateria: 3, finalOverride: 4 }],
        });
        const correctionPath = `/performance/groups/${group.id}/closed-periods/${period.id}/students/${student.id}/subjects/${subject.id}/rectify-final`;
        const submit = (body: object, bearer = token) =>
          request(app!.getHttpServer())
            .post(correctionPath)
            .set('Authorization', 'Bearer ' + bearer)
            .send(body);
        const oldRecord = await prisma.studentAcademicRecord.findUniqueOrThrow({
          where: { id: record.id },
        });
        const payload = {
          expectedRecordId: record.publicId,
          expectedUpdatedAt: oldRecord.updatedAt.toISOString(),
          expectedNotaFinal: 4,
          nuevaDefinitiva: 0,
          motivo: 'Rectificación de prueba autorizada',
          referenciaAutorizacion: 'ACTA-SINTETICA-001',
        };
        // Nothing is enabled by default; no API flips the school flag.
        expect((await submit(payload)).status).toBe(403);
        expect(
          await prisma.studentAcademicRecord.findUniqueOrThrow({
            where: { id: record.id },
          }),
        ).toEqual(oldRecord);
        await prisma.institutionGradingPolicy.update({
          where: { institutionId: school },
          data: { allowClosedPeriodEdits: true },
        }); // synthetic school authorization only
        const availableHistory = await history();
        expect(availableHistory.body.rectification).toEqual({
          status: 'AVAILABLE',
          maxGrade: 5,
        });
        expect(
          availableHistory.body.students[0].records[0].rectificationEligible,
        ).toBe(true);
        expect((await submit(payload, tenantA.profesorToken)).status).toBe(403);
        expect((await submit(payload, tenantB.secretariaToken)).status).toBe(
          404,
        );
        const corrected = await submit(payload);
        expect(corrected.status).toBe(201);
        expect(corrected.headers['cache-control']).toBe('no-store');
        expect(corrected.body).toMatchObject({
          recordId: record.publicId,
          periodId: period.id,
          notaFinal: 0,
          finalOverride: 0,
          finalSource: 'OVERRIDE',
        });
        const correctionAudit = await prisma.auditLog.findUniqueOrThrow({
          where: { id: corrected.body.auditId },
        });
        expect(correctionAudit).toMatchObject({
          userId: tenantA.secretaria.id,
          institutionId: school,
          tableName: 'StudentAcademicRecord',
          recordId: String(record.id),
          action: 'UPDATE',
          oldValues: {
            notaFinal: 4,
            finalOverride: 4,
            finalSource: 'OVERRIDE',
            academicPeriodId: period.id,
            academicOfferingId: offering.id,
          },
          newValues: {
            notaFinal: 0,
            finalOverride: 0,
            finalSource: 'OVERRIDE',
            rectificacion: {
              tipo: 'DEFINITIVA_PERIODO_CERRADO',
              motivo: payload.motivo,
              referenciaAutorizacion: payload.referenciaAutorizacion,
              permisosInstitucionales: {
                allowClosedPeriodEdits: true,
                allowFinalOverride: true,
              },
              reglaVersion: 1,
              escala: 5,
            },
          },
          createdAt: expect.any(Date),
        });
        expect(corrected.body.fecha).toBe(
          correctionAudit.createdAt.toISOString(),
        );
        expect((await read()).body.summary.promedioGeneral).toBe(0);
        expect((await history()).body.students[0]).toMatchObject({
          promedioGeneral: 0,
          records: [{ notaFinal: 0, promedioMateria: 3, finalOverride: 0 }],
        });
        const teacherRead = await request(app!.getHttpServer())
          .get(
            `/performance/groups/${group.id}/closed-periods/${period.id}/students-academic`,
          )
          .set('Authorization', 'Bearer ' + tenantA.profesorToken);
        expect(teacherRead.status).toBe(200);
        expect(teacherRead.body.rectification).toBeUndefined();
        expect(
          teacherRead.body.students[0].records[0].rectificationEligible,
        ).toBeUndefined();
        expect(teacherRead.body.students[0].records[0]).toMatchObject({
          notaFinal: 0,
          promedioMateria: 3,
        });
        expect((await submit(payload)).status).toBe(409);
        const restorePayload = {
          ...payload,
          expectedUpdatedAt: corrected.body.updatedAt,
          expectedNotaFinal: 0,
          nuevaDefinitiva: 4,
          referenciaAutorizacion: 'ACTA-SINTETICA-002',
        };
        const correctedAgain = await submit(restorePayload);
        expect(correctedAgain.status).toBe(201);
        expect((await history()).body.students[0].records[0]).toMatchObject({
          notaFinal: 4,
          promedioMateria: 3,
          finalOverride: 4,
        });
        expect(
          (
            await prisma.academicPeriod.findUniqueOrThrow({
              where: { id: period.id },
            })
          ).closedGradingPolicy,
        ).toEqual(captured);
        const closeAgain = () =>
          request(app!.getHttpServer())
            .put('/academic/periods/' + period.id + '/close')
            .set('Authorization', 'Bearer ' + token);
        expect((await closeAgain()).status).toBe(200);
        expect(
          (
            await prisma.academicPeriod.findUniqueOrThrow({
              where: { id: period.id },
            })
          ).closedGradingPolicy,
        ).toEqual(captured);
        const reopen = () =>
          request(app!.getHttpServer())
            .put('/academic/periods/' + period.id + '/activate')
            .set('Authorization', 'Bearer ' + token);
        // A different policy cannot silently become a historical correction.
        expect((await reopen()).status).toBe(409);
        expect((await changePolicy(mode, oldWeights)).status).toBe(200);
        expect((await reopen()).status).toBe(200);
        expect((await changePolicy('COMPETENCY', newWeights)).status).toBe(409);
        // Reopening administrative context does not bypass the audit-only path.
        const reopenedWrite = await request(app!.getHttpServer())
          .post(
            `/performance/groups/${group.id}/students/${student.id}/subjects/${subject.id}/academic`,
          )
          .set('Authorization', 'Bearer ' + token)
          .send({
            expectedAcademicPeriodId: period.id,
            expectedOfferingId: offering.id,
            finalOverride: 1,
          });
        expect(reopenedWrite.status).toBe(409);
        const ev = await prisma.academicEvaluation.findFirstOrThrow({
          where: { academicOfferingId: offering.id },
        });
        expect(
          (
            await request(app!.getHttpServer())
              .delete(`/academic/evaluations/${ev.id}`)
              .set('Authorization', 'Bearer ' + token)
          ).status,
        ).toBe(409);
        expect(
          await prisma.academicEvaluation.findUniqueOrThrow({
            where: { id: ev.id },
          }),
        ).toEqual(ev);
        expect(
          (
            await submit({
              ...restorePayload,
              expectedUpdatedAt: correctedAgain.body.updatedAt,
              expectedNotaFinal: 4,
              nuevaDefinitiva: 1,
            })
          ).status,
        ).toBe(409);
        expect(
          (
            await prisma.studentAcademicRecord.findUniqueOrThrow({
              where: { id: record.id },
            })
          ).notaFinal,
        ).toBe(4);
        expect((await closeAgain()).status).toBe(200);
        expect((await changePolicy('COMPETENCY', newWeights)).status).toBe(200);
        expect(
          (
            await prisma.academicPeriod.findUniqueOrThrow({
              where: { id: period.id },
            })
          ).closedGradingPolicy,
        ).toEqual(captured);
        // Simulate a pre-migration closed record without contemporaneous proof.
        await prisma.academicPeriod.update({
          where: { id: period.id },
          data: { closedGradingPolicy: Prisma.DbNull },
        });
        expect((await closeAgain()).status).toBe(200);
        expect(
          (
            await prisma.academicPeriod.findUniqueOrThrow({
              where: { id: period.id },
            })
          ).closedGradingPolicy,
        ).toBeNull();
        expect(
          (
            await submit({
              ...restorePayload,
              expectedUpdatedAt: correctedAgain.body.updatedAt,
              expectedNotaFinal: 4,
              nuevaDefinitiva: 1,
            })
          ).status,
        ).toBe(409);
        const unresolved = await read();
        expect(unresolved.status).toBe(200);
        expect(unresolved.body.gradingPolicyStatus).toBe('UNVERIFIED');
        expect(unresolved.body.simulatorInputs).toBeUndefined();
        expect(unresolved.body.summary.promedioGeneral).toBeNull();
        const unresolvedGroup = await history();
        expect(unresolvedGroup.status).toBe(200);
        expect(unresolvedGroup.body).toMatchObject({
          gradingPolicyStatus: 'UNVERIFIED',
          readOnly: true,
          stats: {
            groupAverage: null,
            passingThreshold: null,
            approvedCount: null,
            approvalRate: null,
            coverageCount: 0,
          },
          students: [
            {
              promedioGeneral: null,
              records: [{ notaFinal: 4, promedioMateria: null }],
            },
          ],
        });
        expect(unresolvedGroup.body.rectification).toEqual({
          status: 'UNVERIFIED',
          maxGrade: null,
        });
        expect(
          unresolvedGroup.body.students[0].records[0].rectificationEligible,
        ).toBe(false);
        expect(unresolvedGroup.body.gradingMode).toBeUndefined();
        expect(unresolvedGroup.body.gradeScaleMax).toBeUndefined();
        expect(
          unresolvedGroup.body.students[0].records[0].evaluaciones.map(
            (e: { nota: number }) => e.nota,
          ),
        ).toEqual([5, 1, 3, 3, 3]);
        expect(unresolved.body.records[0]).toMatchObject({
          notaFinal: 4,
          promedioMateria: null,
          finalOverride: 4,
        });
        expect(
          unresolved.body.records[0].evaluaciones.map(
            (e: { grade: number }) => e.grade,
          ),
        ).toEqual([5, 1, 3, 3, 3]);
        await prisma.studentAcademicRecord.update({
          where: { id: record.id },
          data: { notaFinal: null, finalSource: 'NONE', finalOverride: null },
        });
        const pending = await read();
        expect(pending.body.gradingPolicyStatus).toBe('UNVERIFIED');
        expect(pending.body.records[0]).toMatchObject({
          notaFinal: null,
          promedioMateria: null,
        });
        expect(pending.body.summary.promedioGeneral).toBeNull();
        // A legacy reactivation must not turn unverified history into
        // today's calculated gradebook (nor enable ordinary note edits).
        expect((await reopen()).status).toBe(200);
        expect((await read()).status).toBe(409);
        expect((await operational()).status).toBe(409);
        expect(
          (
            await request(app!.getHttpServer())
              .post(
                `/performance/groups/${group.id}/students/${student.id}/subjects/${subject.id}/academic`,
              )
              .set('Authorization', 'Bearer ' + token)
              .send({
                expectedAcademicPeriodId: period.id,
                expectedOfferingId: offering.id,
                finalOverride: 1,
              })
          ).status,
        ).toBe(409);
        expect((await closeAgain()).status).toBe(200);
        expect((await read()).body.gradingPolicyStatus).toBe('UNVERIFIED');
      },
    );
  });

  describe('T015 audited closed definitive rectification', () => {
    it('requires school approval, exact retained context and stale guard; serializes and rolls back atomically', async () => {
      const school = tenantA.institution.id;
      const other = tenantB.institution.id;
      const token = tenantA.secretariaToken;
      const makeGrade = (institutionId: number) =>
        prisma.grade.create({
          data: { institutionId, nombre: 'Rectificación' },
        });
      const makeGroup = (institutionId: number, gradeId: number) =>
        prisma.group.create({
          data: { institutionId, gradeId, nombre: 'R84' },
        });
      const grade = await makeGrade(school);
      const group = await makeGroup(school, grade.id);
      const foreignGrade = await makeGrade(other);
      const foreignGroup = await makeGroup(other, foreignGrade.id);
      const subject = await prisma.subject.create({
        data: { institutionId: school, nombre: 'Rectificar' },
      });
      const foreignSubject = await prisma.subject.create({
        data: { institutionId: other, nombre: 'Ajena' },
      });
      const period = await prisma.academicPeriod.create({
        data: {
          institutionId: school,
          codigo: 'R84',
          nombre: 'R84',
          estado: 'ACTIVE',
          fechaInicio: new Date('2026-01-01'),
          fechaFin: new Date('2026-12-31'),
        },
      });
      const link = await prisma.groupSubject.create({
        data: {
          groupId: group.id,
          subjectId: subject.id,
          academicPeriodId: period.id,
        },
      });
      const offering = await prisma.academicOffering.create({
        data: {
          groupId: group.id,
          subjectId: subject.id,
          academicPeriodId: period.id,
          groupSubjectId: link.id,
        },
      });
      const addStudent = (label: string, institutionId = school) =>
        prisma.user.create({
          data: {
            institutionId,
            nombres: label,
            apellidos: 'Sintético',
            email: `r84-${label}@test.edu`,
            password: HASHED_PASSWORD,
            role: 'ESTUDIANTE',
          },
        });
      const student = await addStudent('alumno');
      const missing = await addStudent('sin-registro');
      const noFinal = await addStudent('sin-definitiva');
      const late = await addStudent('registro-tardio');
      const foreignStudent = await addStudent('ajeno', other);
      const enroll = (studentId: number) =>
        prisma.studentGroup.create({
          data: { studentId, groupId: group.id, academicPeriodId: period.id },
        });
      const enrollment = await enroll(student.id);
      await enroll(missing.id);
      await enroll(noFinal.id);
      await enroll(late.id);
      // A pre-existing inconsistent cross-tenant enrollment must not become a grant.
      await enroll(foreignStudent.id);
      const record = await prisma.studentAcademicRecord.create({
        data: {
          studentId: student.id,
          groupId: group.id,
          subjectId: subject.id,
          academicOfferingId: offering.id,
          notaFinal: 3,
          finalSource: 'COMPUTED',
          inasistenciasJustificadas: 2,
          observaciones: 'Dato sintético intacto',
        },
      });
      const pendingFinal = await prisma.studentAcademicRecord.create({
        data: {
          studentId: noFinal.id,
          groupId: group.id,
          subjectId: subject.id,
          academicOfferingId: offering.id,
          notaFinal: null,
        },
      });
      const ev = await prisma.academicEvaluation.create({
        data: {
          academicOfferingId: offering.id,
          titulo: 'Prueba',
          orden: 1,
          porcentaje: 100,
        },
      });
      const note = await prisma.evaluationGrade.create({
        data: {
          studentGroupId: enrollment.id,
          academicEvaluationId: ev.id,
          nota: 3,
        },
      });
      const policy = await prisma.institutionGradingPolicy.create({
        data: {
          institutionId: school,
          gradeScaleMax: 4,
          passingThreshold: 3,
          allowClosedPeriodEdits: false,
          allowFinalOverride: true,
        },
      });
      const close = await request(app!.getHttpServer())
        .put(`/academic/periods/${period.id}/close`)
        .set('Authorization', 'Bearer ' + token);
      expect(close.status).toBe(200);
      const closed = await prisma.academicPeriod.findUniqueOrThrow({
        where: { id: period.id },
      });
      expect(closed.closedGradingPolicy).toMatchObject({
        gradeScaleMax: 4,
        status: 'FROZEN',
      });
      const lateRecord = await prisma.studentAcademicRecord.create({
        data: {
          studentId: late.id,
          groupId: group.id,
          subjectId: subject.id,
          academicOfferingId: offering.id,
          notaFinal: 3,
          createdAt: new Date(closed.fechaCierre!.getTime() + 1000),
        },
      });
      // Only test fixtures alter policy directly. Current calculation scale 5
      // must NOT permit a value above the historical scale 4.
      await prisma.institutionGradingPolicy.update({
        where: { id: policy.id },
        data: { gradeScaleMax: 5 },
      });
      const payload = {
        expectedRecordId: record.publicId,
        expectedUpdatedAt: record.updatedAt.toISOString(),
        expectedNotaFinal: 3,
        nuevaDefinitiva: 4,
        motivo: 'Revisión sintética autorizada',
        referenciaAutorizacion: 'ACTA-R84-FICTICIA',
      };
      const call = (
        body: object,
        bearer = token,
        g = group.id,
        p = period.id,
        u = student.id,
        s = subject.id,
      ) =>
        request(app!.getHttpServer())
          .post(
            `/performance/groups/${g}/closed-periods/${p}/students/${u}/subjects/${s}/rectify-final`,
          )
          .set('Authorization', 'Bearer ' + bearer)
          .send(body);
      const loadRecord = () =>
        prisma.studentAcademicRecord.findUniqueOrThrow({
          where: { id: record.id },
        });
      const auditCount = () =>
        prisma.auditLog.count({
          where: {
            institutionId: school,
            tableName: 'StudentAcademicRecord',
            recordId: String(record.id),
          },
        });
      expect((await call(payload)).status).toBe(403);
      await prisma.institutionGradingPolicy.update({
        where: { id: policy.id },
        data: { allowClosedPeriodEdits: true, allowFinalOverride: false },
      });
      expect((await call(payload)).status).toBe(403);
      await prisma.institutionGradingPolicy.update({
        where: { id: policy.id },
        data: { allowFinalOverride: true },
      });
      expect((await call(payload, tenantB.secretariaToken)).status).toBe(404);
      expect((await call(payload, token, foreignGroup.id)).status).toBe(403);
      expect(
        (await call(payload, token, group.id, period.id, foreignStudent.id))
          .status,
      ).toBe(404);
      expect(
        (await call(payload, token, group.id, period.id, missing.id)).status,
      ).toBe(404);
      expect(
        (
          await call(
            payload,
            token,
            group.id,
            period.id,
            student.id,
            foreignSubject.id,
          )
        ).status,
      ).toBe(404);
      expect((await call(payload, tenantA.profesorToken)).status).toBe(403);
      const studentToken = await loginUser(app!, student.email);
      expect((await call(payload, studentToken)).status).toBe(403);
      const formerStaff = await prisma.user.create({
        data: {
          institutionId: school,
          nombres: 'Secretaría',
          apellidos: 'Ficticia',
          email: 'r84-former@test.edu',
          password: HASHED_PASSWORD,
          role: 'SECRETARIA',
        },
      });
      const formerToken = await loginUser(app!, formerStaff.email);
      await prisma.user.update({
        where: { id: formerStaff.id },
        data: { role: 'PROFESOR' },
      });
      expect([401, 403]).toContain((await call(payload, formerToken)).status);
      expect(
        (
          await call(
            {
              ...payload,
              expectedRecordId: pendingFinal.publicId,
              expectedUpdatedAt: pendingFinal.updatedAt.toISOString(),
            },
            token,
            group.id,
            period.id,
            noFinal.id,
          )
        ).status,
      ).toBe(409);
      expect(
        (
          await call(
            {
              ...payload,
              expectedRecordId: lateRecord.publicId,
              expectedUpdatedAt: lateRecord.updatedAt.toISOString(),
            },
            token,
            group.id,
            period.id,
            late.id,
          )
        ).status,
      ).toBe(404);
      expect(
        await prisma.studentAcademicRecord.findUniqueOrThrow({
          where: { id: pendingFinal.id },
        }),
      ).toEqual(pendingFinal);
      expect(
        await prisma.studentAcademicRecord.findUniqueOrThrow({
          where: { id: lateRecord.id },
        }),
      ).toEqual(lateRecord);
      expect(
        (
          await call({
            ...payload,
            expectedRecordId: '00000000-0000-4000-8000-000000000001',
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await call({
            ...payload,
            expectedUpdatedAt: '2000-01-01T00:00:00.000Z',
          })
        ).status,
      ).toBe(409);
      expect((await call({ ...payload, expectedNotaFinal: 2 })).status).toBe(
        409,
      );
      expect((await call({ ...payload, nuevaDefinitiva: 3 })).status).toBe(409);
      expect((await call({ ...payload, nuevaDefinitiva: 5 })).status).toBe(409);
      for (const invalid of [
        { nuevaDefinitiva: -1 },
        { nuevaDefinitiva: '4' },
        { nuevaDefinitiva: null },
        { motivo: '     ' },
        { motivo: '........' },
        { motivo: 'x'.repeat(501) },
        { referenciaAutorizacion: '' },
        { expectedUpdatedAt: '2027-01-01' },
        { expectedNotaFinal: null },
        { evaluaciones: [] },
      ])
        expect((await call({ ...payload, ...invalid })).status).toBe(400);
      await prisma.studentGroup.update({
        where: { id: enrollment.id },
        data: { status: 'WITHDRAWN' },
      });
      expect((await call(payload)).status).toBe(404);
      await prisma.studentGroup.update({
        where: { id: enrollment.id },
        data: { status: 'CLOSED', deletedAt: new Date() },
      });
      expect((await call(payload)).status).toBe(404);
      await prisma.studentGroup.update({
        where: { id: enrollment.id },
        data: { deletedAt: null },
      });
      await prisma.academicOffering.update({
        where: { id: offering.id },
        data: { deletedAt: new Date() },
      });
      expect((await call(payload)).status).toBe(404);
      await prisma.academicOffering.update({
        where: { id: offering.id },
        data: { deletedAt: null },
      });
      await prisma.user.update({
        where: { id: student.id },
        data: { deletedAt: new Date() },
      });
      expect((await call(payload)).status).toBe(404);
      await prisma.user.update({
        where: { id: student.id },
        data: { deletedAt: null },
      });
      expect(await loadRecord()).toEqual(record);
      expect(await auditCount()).toBe(0);
      const advisory = await request(app!.getHttpServer())
        .get(
          `/performance/groups/${group.id}/closed-periods/${period.id}/students-academic`,
        )
        .set('Authorization', 'Bearer ' + token);
      expect(advisory.status).toBe(200);
      expect(advisory.body.rectification).toEqual({
        status: 'AVAILABLE',
        maxGrade: 4,
      });
      const advisoryStudents = advisory.body.students as {
        student: { id: number };
        records: { rectificationEligible: boolean }[];
      }[];
      expect(
        advisoryStudents.find((s) => s.student.id === student.id)?.records[0]
          .rectificationEligible,
      ).toBe(true);
      expect(
        advisoryStudents.find((s) => s.student.id === noFinal.id)?.records[0]
          .rectificationEligible,
      ).toBe(false);
      expect(
        advisoryStudents.find((s) => s.student.id === late.id)?.records[0]
          .rectificationEligible,
      ).toBe(false);
      expect(
        advisoryStudents.find((s) => s.student.id === missing.id)?.records,
      ).toEqual([]);
      expect(
        advisoryStudents.some((s) => s.student.id === foreignStudent.id),
      ).toBe(false);
      const results = await Promise.all([
        call(payload),
        call({ ...payload, nuevaDefinitiva: 0 }),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(await auditCount()).toBe(1);
      const committed = await loadRecord();
      expect([4, 0]).toContain(committed.notaFinal);
      expect(committed).toMatchObject({
        finalSource: 'OVERRIDE',
        finalOverride: committed.notaFinal,
        updatedByTeacherId: tenantA.secretaria.id,
      });
      const next = {
        ...payload,
        expectedUpdatedAt: committed.updatedAt.toISOString(),
        expectedNotaFinal: committed.notaFinal,
        nuevaDefinitiva: 2,
      };
      await prisma.$executeRaw`CREATE FUNCTION rec84_fail_rectification_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."tableName" = 'StudentAcademicRecord' AND NEW."newValues"->'rectificacion'->>'tipo' = 'DEFINITIVA_PERIODO_CERRADO' THEN RAISE EXCEPTION 'synthetic rectification audit failure'; END IF; RETURN NEW; END $$`;
      try {
        await prisma.$executeRaw`CREATE TRIGGER rec84_fail_rectification_audit BEFORE INSERT ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION rec84_fail_rectification_audit()`;
        expect((await call(next)).status).toBe(500);
        expect(await loadRecord()).toEqual(committed);
        expect(await auditCount()).toBe(1);
      } finally {
        await prisma.$executeRaw`DROP TRIGGER IF EXISTS rec84_fail_rectification_audit ON "AuditLog"`;
        await prisma.$executeRaw`DROP FUNCTION IF EXISTS rec84_fail_rectification_audit()`;
      }
      expect((await call(next)).status).toBe(201);
      expect(await auditCount()).toBe(2);
      expect(
        await prisma.evaluationGrade.findUniqueOrThrow({
          where: { id: note.id },
        }),
      ).toEqual(note);
      expect(
        await prisma.academicEvaluation.findUniqueOrThrow({
          where: { id: ev.id },
        }),
      ).toEqual(ev);
      expect(
        await prisma.academicPeriod.findUniqueOrThrow({
          where: { id: period.id },
        }),
      ).toEqual(closed);
      expect(await loadRecord()).toMatchObject({
        notaFinal: 2,
        inasistenciasJustificadas: 2,
        observaciones: 'Dato sintético intacto',
      });
      const current = await loadRecord();
      const draftPayload = {
        ...next,
        expectedUpdatedAt: current.updatedAt.toISOString(),
        expectedNotaFinal: 2,
        nuevaDefinitiva: 1,
      };
      // An already submitted correction must observe revocation that wins
      // the shared institution lock, not authorize from stale request state.
      let pending: Promise<{ status: number }> | undefined;
      let waiting = false;
      let revokedResult: { status: number } | undefined;
      try {
        await prisma.$transaction(
          async (tx) => {
            await tx.$queryRaw`SELECT id FROM "Institution" WHERE id = ${school} FOR NO KEY UPDATE`;
            pending = call(draftPayload).then((response) => ({
              status: response.status,
            }));
            for (let attempt = 0; attempt < 80 && !waiting; attempt++) {
              // Poll through a separate connection, not the lock holder's
              // transaction-local statistics snapshot.
              const [check] = await prisma.$queryRaw<{ waiting: boolean }[]>`
              SELECT EXISTS(SELECT 1 FROM pg_stat_activity
                WHERE datname = current_database() AND wait_event_type = 'Lock'
                  AND query LIKE '%FROM "Institution" WHERE id%'
              ) AS waiting`;
              waiting = check.waiting;
              if (!waiting)
                await new Promise((resolve) => setTimeout(resolve, 50));
            }
            await tx.institutionGradingPolicy.update({
              where: { id: policy.id },
              data: { allowClosedPeriodEdits: false },
            });
          },
          { timeout: 15000 },
        );
      } finally {
        // Drain the HTTP request even if the observation fails, before the
        // next test's disposable database cleanup.
        if (pending) revokedResult = await pending;
      }
      expect(waiting).toBe(true);
      expect(revokedResult?.status).toBe(403);
      expect(await loadRecord()).toEqual(current);
      expect(await auditCount()).toBe(2);
      await prisma.institutionGradingPolicy.update({
        where: { id: policy.id },
        data: { allowClosedPeriodEdits: true },
      });
      await prisma.academicPeriod.update({
        where: { id: period.id },
        data: { closedGradingPolicy: Prisma.DbNull },
      });
      expect((await call(draftPayload)).status).toBe(409);
      expect(await loadRecord()).toEqual(current);
      expect(await auditCount()).toBe(2);
      // After institutional suspension the previous token cannot rectify.
      await prisma.institution.update({
        where: { id: school },
        data: { activa: false },
      });
      expect([401, 403]).toContain((await call(draftPayload)).status);
      expect(await loadRecord()).toEqual(current);
    });
  });

  describe('T015 closed group historical authorization', () => {
    it('isolates periods, enrollments and exact subject grants, including after revocation', async () => {
      const school = tenantA.institution.id;
      const foreign = tenantB.institution.id;
      const grade = await prisma.grade.create({
        data: { institutionId: school, nombre: 'Histórico' },
      });
      const group = await prisma.group.create({
        data: {
          institutionId: school,
          gradeId: grade.id,
          nombre: 'H',
          directorId: tenantA.profesor.id,
        },
      });
      const otherGrade = await prisma.grade.create({
        data: { institutionId: foreign, nombre: 'Otra' },
      });
      const otherGroup = await prisma.group.create({
        data: { institutionId: foreign, gradeId: otherGrade.id, nombre: 'H' },
      });
      const a = await prisma.subject.create({
        data: { institutionId: school, nombre: 'A' },
      });
      const b = await prisma.subject.create({
        data: { institutionId: school, nombre: 'B' },
      });
      const bad = await prisma.subject.create({
        data: { institutionId: foreign, nombre: 'Externa' },
      });
      const weights = {
        COGNITIVE: 30,
        PROCEDURAL: 30,
        ATTITUDINAL: 30,
        SELF_EVAL: 5,
        CO_EVAL: 5,
      };
      const makePeriod = (
        codigo: string,
        institutionId: number,
        estado: 'CLOSED' | 'ACTIVE',
        threshold: number,
      ) =>
        prisma.academicPeriod.create({
          data: {
            institutionId,
            codigo,
            nombre: codigo,
            estado,
            fechaInicio: new Date('2026-01-01'),
            fechaFin: new Date('2026-12-30'),
            fechaCierre: estado === 'CLOSED' ? new Date('2026-12-31') : null,
            closedGradingPolicy:
              estado === 'CLOSED'
                ? {
                    version: 1,
                    status: 'FROZEN',
                    gradingMode: 'COMPETENCY',
                    gradeScaleMax: 5,
                    passingThreshold: threshold,
                    competencyWeights:
                      codigo === 'H2'
                        ? {
                            ...weights,
                            COGNITIVE: 60,
                            PROCEDURAL: 10,
                            ATTITUDINAL: 20,
                          }
                        : weights,
                  }
                : Prisma.DbNull,
          },
        });
      const first = await makePeriod('H1', school, 'CLOSED', 3);
      const second = await makePeriod('H2', school, 'CLOSED', 4);
      const active = await makePeriod('H3', school, 'ACTIVE', 3);
      const other = await makePeriod('HX', foreign, 'CLOSED', 3);
      const linkA = await prisma.groupSubject.create({
        data: { groupId: group.id, subjectId: a.id },
      });
      const linkB = await prisma.groupSubject.create({
        data: { groupId: group.id, subjectId: b.id },
      });
      const offer = (
        periodId: number,
        subjectId: number,
        groupSubjectId?: number,
        groupId = group.id,
      ) =>
        prisma.academicOffering.create({
          data: {
            groupId,
            subjectId,
            academicPeriodId: periodId,
            groupSubjectId,
            createdAt: new Date('2026-02-01'),
          },
        });
      const a1 = await offer(first.id, a.id, linkA.id);
      const b1 = await offer(first.id, b.id, linkB.id);
      const a2 = await offer(second.id, a.id, linkA.id);
      const a3 = await offer(active.id, a.id, linkA.id);
      // Inconsistent cross-tenant rows cannot expand the result, even for Secretaría.
      const foreignSubject = await offer(first.id, bad.id);
      const crossPeriod = await offer(other.id, a.id, linkA.id);
      const otherOffering = await offer(
        other.id,
        bad.id,
        undefined,
        otherGroup.id,
      );
      const makeStudent = (
        label: string,
        institutionId = school,
        deleted = false,
      ) =>
        prisma.user.create({
          data: {
            institutionId,
            nombres: label,
            apellidos: 'Ficticio',
            email: 'hist-' + label + '@test.edu',
            password: HASHED_PASSWORD,
            role: 'ESTUDIANTE',
            ...(deleted ? { deletedAt: new Date() } : {}),
          },
        });
      const student = await makeStudent('retained');
      const future = await makeStudent('future');
      const withdrawn = await makeStudent('withdrawn');
      const deleted = await makeStudent('deleted', school, true);
      const foreignStudent = await makeStudent('foreign', foreign);
      const removedEnrollment = await makeStudent('removed-enrollment');
      const lateEnrollment = await makeStudent('late-enrollment');
      const enroll = (
        studentId: number,
        academicPeriodId: number,
        status: 'ACTIVE' | 'CLOSED' | 'PROMOTED' | 'WITHDRAWN',
        deletedAt?: Date,
        groupId = group.id,
      ) =>
        prisma.studentGroup.create({
          data: {
            studentId,
            groupId,
            academicPeriodId,
            status,
            deletedAt,
            createdAt: new Date('2026-02-01'),
          },
        });
      const e1 = await enroll(student.id, first.id, 'PROMOTED');
      const e2 = await enroll(student.id, second.id, 'CLOSED');
      await enroll(future.id, active.id, 'ACTIVE');
      await enroll(withdrawn.id, first.id, 'WITHDRAWN');
      await enroll(deleted.id, first.id, 'CLOSED');
      await enroll(foreignStudent.id, first.id, 'CLOSED');
      await enroll(removedEnrollment.id, first.id, 'CLOSED', new Date());
      const late = await enroll(lateEnrollment.id, first.id, 'CLOSED');
      await prisma.studentGroup.update({
        where: { id: late.id },
        data: { createdAt: new Date('2027-01-01') },
      });
      await enroll(
        foreignStudent.id,
        other.id,
        'CLOSED',
        undefined,
        otherGroup.id,
      );
      const record = (
        studentId: number,
        academicOfferingId: number | null,
        subjectId: number,
        notaFinal: number | null,
        groupId = group.id,
      ) =>
        prisma.studentAcademicRecord.create({
          data: {
            studentId,
            groupId,
            subjectId,
            academicOfferingId,
            notaFinal,
          },
        });
      await record(student.id, a1.id, a.id, 3);
      await record(student.id, b1.id, b.id, 5);
      await record(student.id, a2.id, a.id, 3.5);
      await record(future.id, a3.id, a.id, 1);
      await record(student.id, null, a.id, 1);
      await record(student.id, foreignSubject.id, bad.id, 1);
      await record(student.id, crossPeriod.id, a.id, 1);
      await record(
        foreignStudent.id,
        otherOffering.id,
        bad.id,
        5,
        otherGroup.id,
      );
      for (const user of [
        withdrawn,
        deleted,
        foreignStudent,
        removedEnrollment,
        lateEnrollment,
      ])
        await record(user.id, a1.id, a.id, 5);
      const evaluation = await prisma.academicEvaluation.create({
        data: {
          academicOfferingId: a1.id,
          titulo: 'Solo H1',
          orden: 1,
          porcentaje: 100,
        },
      });
      await prisma.evaluationGrade.create({
        data: {
          academicEvaluationId: evaluation.id,
          studentGroupId: e1.id,
          nota: 3,
        },
      });
      // Corrupt grade/enrollment association from H2 must not contaminate H1.
      await prisma.evaluationGrade.create({
        data: {
          academicEvaluationId: evaluation.id,
          studentGroupId: e2.id,
          nota: 5,
        },
      });
      for (const [index, category] of (
        [
          'COGNITIVE',
          'PROCEDURAL',
          'ATTITUDINAL',
          'SELF_EVAL',
          'CO_EVAL',
        ] as const
      ).entries()) {
        const eval2 = await prisma.academicEvaluation.create({
          data: {
            academicOfferingId: a2.id,
            titulo: 'H2 ' + category,
            orden: index + 1,
            competencyCategory: category,
            porcentaje: weights[category],
          },
        });
        await prisma.evaluationGrade.create({
          data: {
            academicEvaluationId: eval2.id,
            studentGroupId: e2.id,
            nota: [5, 1, 3, 3, 3][index],
          },
        });
      }
      const read = (p: number, token = tenantA.secretariaToken, g = group.id) =>
        request(app!.getHttpServer())
          .get(`/performance/groups/${g}/closed-periods/${p}/students-academic`)
          .set('Authorization', 'Bearer ' + token);
      expect((await read(first.id, tenantA.profesorToken)).status).toBe(403); // director alone
      await prisma.teacherAssignment.create({
        data: {
          teacherId: tenantA.profesor.id,
          groupId: group.id,
          subjectId: a.id,
          academicOfferingId: a3.id,
        },
      });
      expect((await read(first.id, tenantA.profesorToken)).status).toBe(404); // current, not historical
      await prisma.teacherOfferingAssignment.create({
        data: {
          teacherId: tenantA.profesor.id,
          academicOfferingId: a1.id,
          createdAt: new Date('2027-01-01'),
        },
      });
      expect((await read(first.id, tenantA.profesorToken)).status).toBe(404); // after close
      await prisma.teacherOfferingAssignment.update({
        where: {
          teacherId_academicOfferingId: {
            teacherId: tenantA.profesor.id,
            academicOfferingId: a1.id,
          },
        },
        data: { createdAt: new Date('2026-02-02') },
      });
      const secretary = await read(first.id);
      expect(secretary.status).toBe(200);
      expect(secretary.body.subjects.map((s: { id: number }) => s.id)).toEqual([
        a.id,
        b.id,
      ]);
      expect(secretary.body.students).toHaveLength(1);
      expect(secretary.body.students[0]).toMatchObject({
        student: { id: student.id },
        promedioGeneral: 4,
        legacyRecords: [],
      });
      expect(secretary.body.stats).toMatchObject({
        totalStudents: 1,
        groupAverage: 4,
        passingThreshold: 3,
      });
      const teacher = await read(first.id, tenantA.profesorToken);
      expect(teacher.status).toBe(200);
      expect(teacher.body).toMatchObject({
        scope: 'ASSIGNED_SUBJECTS',
        subjects: [{ id: a.id }],
        stats: { groupAverage: 3, totalStudents: 1 },
      });
      expect(teacher.body.students[0].records).toHaveLength(1);
      expect(teacher.body.students[0].records[0].evaluaciones).toMatchObject([
        { titulo: 'Solo H1', nota: 3 },
      ]);
      const secondRead = await read(second.id);
      expect(secondRead.status).toBe(200);
      expect(secondRead.body).toMatchObject({
        academicPeriod: { id: second.id },
        stats: { groupAverage: 3.5, passingThreshold: 4, approvedCount: 0 },
        students: [{ records: [{ promedioMateria: 4, notaFinal: 3.5 }] }],
      });
      expect((await read(second.id, tenantA.profesorToken)).status).toBe(404);
      expect((await read(active.id)).status).toBe(404);
      expect((await read(other.id)).status).toBe(404);
      expect((await read(first.id, tenantB.secretariaToken)).status).toBe(404);
      expect(
        (await read(other.id, tenantA.secretariaToken, otherGroup.id)).status,
      ).toBe(404);
      expect(
        (await read(other.id, tenantB.secretariaToken, otherGroup.id)).status,
      ).toBe(200);
      const studentToken = await loginUser(app!, student.email);
      expect((await read(first.id, studentToken)).status).toBe(403);
      const operational = await request(app!.getHttpServer())
        .get(`/performance/groups/${group.id}/students-academic?v=2`)
        .set('Authorization', 'Bearer ' + tenantA.secretariaToken);
      expect(operational.status).toBe(200);
      expect(operational.body.students).toHaveLength(1);
      expect(operational.body.students[0].student.id).toBe(future.id);
      // Even an active-period student cannot submit a write using a historic context.
      const staleWrite = await request(app!.getHttpServer())
        .post(
          `/performance/groups/${group.id}/students/${future.id}/subjects/${a.id}/academic`,
        )
        .set('Authorization', 'Bearer ' + tenantA.secretariaToken)
        .send({
          expectedAcademicPeriodId: first.id,
          expectedOfferingId: a1.id,
          notaFinal: 5,
        });
      expect(staleWrite.status).toBe(409);
      expect((await read(first.id)).body).toEqual(secretary.body);
      await prisma.teacherAssignment.deleteMany({
        where: { teacherId: tenantA.profesor.id, groupId: group.id },
      });
      expect((await read(first.id, tenantA.profesorToken)).status).toBe(403); // retained mirror and director cannot grant access
      await prisma.teacherAssignment.create({
        data: {
          teacherId: tenantA.profesor.id,
          groupId: group.id,
          subjectId: b.id,
        },
      });
      expect((await read(first.id, tenantA.profesorToken)).status).toBe(404); // current B cannot revive revoked historical A

      await prisma.academicPeriod.update({
        where: { id: second.id },
        data: { closedGradingPolicy: { version: 99, status: 'FROZEN' } },
      });
      const invalid = await read(second.id);
      expect(invalid.status).toBe(200);
      expect(invalid.body).toMatchObject({
        gradingPolicyStatus: 'UNVERIFIED',
        stats: { groupAverage: null, approvalRate: null },
        students: [
          {
            promedioGeneral: null,
            records: [{ notaFinal: 3.5, promedioMateria: null }],
          },
        ],
      });
    });
  });

  describe('P0 institutional grading policy integrity', () => {
    it('rejects invalid weights, isolates tenants, and allows explicit repair without rewriting academic history', async () => {
      const school = tenantA.institution.id;
      const other = tenantB.institution.id;
      const endpoint = '/academic/grading-policy';
      const put = (body: object, token = tenantA.secretariaToken) =>
        request(app!.getHttpServer())
          .put(endpoint)
          .set('Authorization', `Bearer ${token}`)
          .send(body);
      const get = () =>
        request(app!.getHttpServer())
          .get(endpoint)
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      const readPolicy = (institutionId: number) =>
        prisma.institutionGradingPolicy.findUniqueOrThrow({
          where: { institutionId },
        });
      const auditCount = () =>
        prisma.auditLog.count({
          where: {
            institutionId: school,
            tableName: 'InstitutionGradingPolicy',
          },
        });
      const supplied = { COGNITIVE: 60.1, PROCEDURAL: 39.9 };
      const canonical = {
        ...supplied,
        ATTITUDINAL: 0,
        SELF_EVAL: 0,
        CO_EVAL: 0,
      };
      expect(
        (
          await put(
            {
              gradingMode: 'COMPETENCY',
              competencyWeights: { COGNITIVE: 100 },
            },
            tenantB.secretariaToken,
          )
        ).status,
      ).toBe(200);
      const foreign = await readPolicy(other);
      const created = await put({
        gradingMode: 'COMPETENCY',
        competencyWeights: supplied,
      });
      expect(created.status).toBe(200);
      expect(created.body.competencyWeights).toEqual(canonical);
      const saved = await readPolicy(school);
      expect(await auditCount()).toBe(1);
      for (const competencyWeights of [
        { COGNITIVE: -10, PROCEDURAL: 110 },
        { COGNITIVE: 60, UNKNOWN: 40 },
        { COGNITIVE: 100, PROCEDURAL: false },
        { COGNITIVE: 100, PROCEDURAL: null },
        { COGNITIVE: 99.7 },
        { COGNITIVE: 101 },
        { COGNITIVE: '100' },
        null,
        [],
      ]) {
        expect(
          (await put({ gradingMode: 'COMPETENCY', competencyWeights })).status,
        ).toBe(400);
        expect(await readPolicy(school)).toEqual(saved);
      }
      expect(
        (
          await put({
            gradingMode: 'SIMPLE',
            competencyWeights: { COGNITIVE: -10, PROCEDURAL: 110 },
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await put(
            { gradingMode: 'COMPETENCY', competencyWeights: supplied },
            tenantA.profesorToken,
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await put({
            gradingMode: 'COMPETENCY',
            competencyWeights: supplied,
            institutionId: other,
          })
        ).status,
      ).toBe(403);
      // TenantBoundaryGuard rejects an explicit foreign institution before DTO
      // validation. An unrelated extra field is still a 400 whitelist error.
      expect(
        (
          await put({
            gradingMode: 'COMPETENCY',
            competencyWeights: supplied,
            unexpectedField: true,
          })
        ).status,
      ).toBe(400);
      expect(
        (await put({ gradingMode: 'COMPETENCY', competencyWeights: supplied }))
          .status,
      ).toBe(200);
      expect(await readPolicy(school)).toEqual(saved);
      expect(await auditCount()).toBe(1);
      expect(await readPolicy(other)).toEqual(foreign);

      // A real audit failure must roll back the configuration write.
      await prisma.$executeRaw`CREATE FUNCTION rec60_fail_policy_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."tableName" = 'InstitutionGradingPolicy' THEN RAISE EXCEPTION 'synthetic policy audit failure'; END IF; RETURN NEW; END $$`;
      try {
        await prisma.$executeRaw`CREATE TRIGGER rec60_fail_policy_audit BEFORE INSERT ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION rec60_fail_policy_audit()`;
        expect(
          (
            await put({
              gradingMode: 'COMPETENCY',
              competencyWeights: { COGNITIVE: 100 },
            })
          ).status,
        ).toBe(500);
        expect(await readPolicy(school)).toEqual(saved);
        expect(await auditCount()).toBe(1);
      } finally {
        await prisma.$executeRaw`DROP TRIGGER IF EXISTS rec60_fail_policy_audit ON "AuditLog"`;
        await prisma.$executeRaw`DROP FUNCTION IF EXISTS rec60_fail_policy_audit()`;
      }

      // Inject only synthetic historical corruption, not via the real endpoint.
      const malformed = { COGNITIVE: -10, PROCEDURAL: 110 };
      const legacy = await prisma.institutionGradingPolicy.update({
        where: { institutionId: school },
        data: { competencyWeights: malformed },
      });
      const repairView = await get();
      expect(repairView.status).toBe(200);
      expect(repairView.body).toEqual({
        gradingMode: 'COMPETENCY',
        competencyWeights: malformed,
      });
      const teacherView = await request(app!.getHttpServer())
        .get(endpoint)
        .set('Authorization', `Bearer ${tenantA.profesorToken}`);
      expect(teacherView.status).toBe(200);
      expect(teacherView.body).toEqual({
        gradingMode: 'COMPETENCY',
        competencyWeights: null,
      });
      expect((await put({ gradingMode: 'COMPETENCY' })).status).toBe(409);
      expect(await readPolicy(school)).toEqual(legacy);

      const grade = await prisma.grade.create({
        data: { institutionId: school, nombre: 'Grado política C60' },
      });
      const group = await prisma.group.create({
        data: { institutionId: school, gradeId: grade.id, nombre: 'Grupo C60' },
      });
      const period = await prisma.academicPeriod.create({
        data: {
          institutionId: school,
          nombre: 'P1 C60',
          codigo: 'POLICY-C60',
          estado: 'ACTIVE',
          fechaInicio: new Date('2027-01-01'),
          fechaFin: new Date('2027-12-31'),
        },
      });
      const subject = await prisma.subject.create({
        data: { institutionId: school, nombre: 'Materia C60' },
      });
      const link = await prisma.groupSubject.create({
        data: {
          groupId: group.id,
          subjectId: subject.id,
          academicPeriodId: period.id,
        },
      });
      const offering = await prisma.academicOffering.create({
        data: {
          groupId: group.id,
          subjectId: subject.id,
          academicPeriodId: period.id,
          groupSubjectId: link.id,
        },
      });
      const student = await prisma.user.create({
        data: {
          institutionId: school,
          nombres: 'Alumno',
          apellidos: 'C60',
          email: `policy.c60.${school}@test.edu`,
          password: HASHED_PASSWORD,
          role: 'ESTUDIANTE',
        },
      });
      await prisma.studentGroup.create({
        data: {
          studentId: student.id,
          groupId: group.id,
          academicPeriodId: period.id,
        },
      });
      const gradeRecord = await prisma.studentAcademicRecord.create({
        data: {
          studentId: student.id,
          groupId: group.id,
          subjectId: subject.id,
          academicOfferingId: offering.id,
          notaFinal: 4,
          finalOverride: 4,
          finalSource: 'OVERRIDE',
        },
      });
      const studentReport = () =>
        request(app!.getHttpServer())
          .get(`/performance/students/${student.id}/academic?v=2`)
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      const league = () =>
        request(app!.getHttpServer())
          .get(`/performance/groups/${group.id}`)
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      const rank = () =>
        request(app!.getHttpServer())
          .get(`/performance/grades/${grade.id}/ranking`)
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      expect((await league()).status).toBe(409);
      expect((await rank()).status).toBe(409);
      expect((await studentReport()).status).toBe(409);
      const gradeWrite = await request(app!.getHttpServer())
        .post(
          `/performance/groups/${group.id}/students/${student.id}/subjects/${subject.id}/academic`,
        )
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({
          expectedAcademicPeriodId: period.id,
          expectedOfferingId: offering.id,
          finalOverride: 1,
        });
      expect(gradeWrite.status).toBe(409);
      expect(
        await prisma.studentAcademicRecord.findUniqueOrThrow({
          where: { id: gradeRecord.id },
        }),
      ).toEqual(gradeRecord);

      expect(
        await prisma.gradePerformance.count({
          where: { groupId: group.id, academicPeriodId: period.id },
        }),
      ).toBe(0);

      // Dormant invalid competency weights do not affect SIMPLE. The old
      // configuration is preserved until an explicit correction is submitted.
      expect((await put({ gradingMode: 'SIMPLE' })).status).toBe(200);
      expect((await readPolicy(school)).competencyWeights).toEqual(malformed);
      expect((await league()).status).toBe(200);
      expect((await put({ gradingMode: 'COMPETENCY' })).status).toBe(409);
      expect(
        (await put({ gradingMode: 'COMPETENCY', competencyWeights: supplied }))
          .status,
      ).toBe(200);
      expect((await readPolicy(school)).competencyWeights).toEqual(canonical);
      expect((await league()).status).toBe(200);
      const repairedReport = await studentReport();
      expect(repairedReport.status).toBe(200);
      expect(repairedReport.body.records[0]).toMatchObject({
        notaFinal: 4,
        finalSource: 'OVERRIDE',
      });
      expect(
        await prisma.studentAcademicRecord.findUniqueOrThrow({
          where: { id: gradeRecord.id },
        }),
      ).toEqual(gradeRecord);
      expect(await auditCount()).toBe(3);
      expect(await readPolicy(other)).toEqual(foreign);
    });
  });

  describe('P0 league snapshots', () => {
    it('uses each tenant grading policy consistently in league detail and ranking', async () => {
      const fixtures = [
        {
          tenant: tenantA,
          mode: 'SIMPLE' as const,
          provisional: 2.6,
          provisionalApproval: 0,
          provisionalScore: 11.7,
          max: 10,
          threshold: 7,
          normalized: 40,
          approval: 0,
          score: 18,
        },
        {
          tenant: tenantB,
          mode: 'COMPETENCY' as const,
          provisional: 4.4,
          provisionalApproval: 100,
          provisionalScore: 64.6,
          max: 5,
          threshold: 3.5,
          normalized: 80,
          approval: 100,
          score: 61,
        },
      ];
      for (const fixture of fixtures) {
        const school = fixture.tenant.institution.id;
        await prisma.institutionGradingPolicy.upsert({
          where: { institutionId: school },
          create: {
            institutionId: school,
            gradeScaleMax: fixture.max,
            passingThreshold: fixture.threshold,
            gradingMode: fixture.mode,
            competencyWeights: {
              COGNITIVE: 20,
              PROCEDURAL: 80,
              ATTITUDINAL: 0,
              SELF_EVAL: 0,
              CO_EVAL: 0,
            },
          },
          update: {
            gradeScaleMax: fixture.max,
            passingThreshold: fixture.threshold,
            gradingMode: fixture.mode,
            competencyWeights: {
              COGNITIVE: 20,
              PROCEDURAL: 80,
              ATTITUDINAL: 0,
              SELF_EVAL: 0,
              CO_EVAL: 0,
            },
          },
        });
        const grade = await prisma.grade.create({
          data: { institutionId: school, nombre: 'Grado liga C57' },
        });
        const group = await prisma.group.create({
          data: {
            institutionId: school,
            gradeId: grade.id,
            nombre: 'Refuerzo C57',
          },
        });
        const subject = await prisma.subject.create({
          data: { institutionId: school, nombre: 'Materia C57' },
        });
        const period = await prisma.academicPeriod.create({
          data: {
            institutionId: school,
            nombre: 'P1 C57',
            codigo: 'LIGA-C57',
            estado: 'ACTIVE',
            fechaInicio: new Date('2027-01-01'),
            fechaFin: new Date('2027-12-31'),
          },
        });
        const link = await prisma.groupSubject.create({
          data: {
            groupId: group.id,
            subjectId: subject.id,
            academicPeriodId: period.id,
          },
        });
        const offering = await prisma.academicOffering.create({
          data: {
            groupId: group.id,
            subjectId: subject.id,
            academicPeriodId: period.id,
            groupSubjectId: link.id,
          },
        });
        const student = await prisma.user.create({
          data: {
            institutionId: school,
            nombres: 'Alumno',
            apellidos: 'C57',
            email: `ligas.c57.${school}@test.edu`,
            password: HASHED_PASSWORD,
            role: 'ESTUDIANTE',
          },
        });
        const enrollment = await prisma.studentGroup.create({
          data: {
            studentId: student.id,
            groupId: group.id,
            academicPeriodId: period.id,
          },
        });
        const record = await prisma.studentAcademicRecord.create({
          data: {
            studentId: student.id,
            groupId: group.id,
            subjectId: subject.id,
            academicOfferingId: offering.id,
            notaFinal: 4,
          },
        });
        const token = fixture.tenant.secretariaToken;
        const detail = await request(app.getHttpServer())
          .get(`/performance/groups/${group.id}`)
          .set('Authorization', `Bearer ${token}`);
        expect(detail.status).toBe(200);
        expect(detail.body).toMatchObject({
          promedioGeneral: 4,
          aprobacion: fixture.approval,
          leagueScore: fixture.score,
          scoreBreakdown: { promedio: { normalized: fixture.normalized } },
        });
        const rank = await request(app.getHttpServer())
          .get(`/performance/grades/${grade.id}/ranking`)
          .set('Authorization', `Bearer ${token}`);
        expect(rank.status).toBe(200);
        expect(rank.body).toEqual([
          expect.objectContaining({
            groupId: group.id,
            score: fixture.score,
            aprobacion: fixture.approval,
            scoreBreakdown: expect.objectContaining({
              promedio: expect.objectContaining({
                normalized: fixture.normalized,
              }),
            }),
          }),
        ]);
        expect(
          await prisma.studentAcademicRecord.findUnique({
            where: { id: record.id },
          }),
        ).toEqual(record);

        // A pending imported grade has evaluations but no stored final. Use
        // identical evaluations in both tenants, different institutional modes.
        const evaluationRows = await Promise.all(
          [
            {
              title: 'A',
              grade: 2,
              percentage: 80,
              category: 'COGNITIVE' as const,
            },
            {
              title: 'B',
              grade: 5,
              percentage: 20,
              category: 'PROCEDURAL' as const,
            },
          ].map(async (entry, index) => {
            const evaluation = await prisma.academicEvaluation.create({
              data: {
                academicOfferingId: offering.id,
                titulo: entry.title,
                orden: index + 1,
                termSlot: 1,
                porcentaje: entry.percentage,
                competencyCategory: entry.category,
              },
            });
            return prisma.evaluationGrade.create({
              data: {
                academicEvaluationId: evaluation.id,
                studentGroupId: enrollment.id,
                nota: entry.grade,
              },
            });
          }),
        );
        const pending = await prisma.studentAcademicRecord.update({
          where: { id: record.id },
          data: { notaFinal: null, finalSource: 'NONE', finalOverride: null },
        });
        const get = (path: string) =>
          request(app.getHttpServer())
            .get(path)
            .set('Authorization', `Bearer ${token}`);
        const [league, rankingV2, studentV2, groupV2] = await Promise.all([
          get(`/performance/groups/${group.id}`),
          get(`/performance/grades/${grade.id}/ranking`),
          get(`/performance/students/${student.id}/academic?v=2`),
          get(`/performance/groups/${group.id}/students-academic?v=2`),
        ]);
        expect([
          league.status,
          rankingV2.status,
          studentV2.status,
          groupV2.status,
        ]).toEqual([200, 200, 200, 200]);
        expect(league.body).toMatchObject({
          promedioGeneral: fixture.provisional,
          aprobacion: fixture.provisionalApproval,
          leagueScore: fixture.provisionalScore,
        });
        expect(rankingV2.body).toEqual([
          expect.objectContaining({
            groupId: group.id,
            promedioGeneral: fixture.provisional,
            aprobacion: fixture.provisionalApproval,
            score: fixture.provisionalScore,
          }),
        ]);
        expect(studentV2.body.records[0]).toMatchObject({
          notaFinal: null,
          promedioMateria: fixture.provisional,
        });
        expect(groupV2.body.students[0].records[0]).toMatchObject({
          notaFinal: null,
          promedioMateria: fixture.provisional,
        });
        const legacy = await get(
          `/performance/students/${student.id}/academic`,
        );
        expect(legacy.status).toBe(200);
        expect(legacy.body.records[0].promedioMateria).toBe(3.5);
        expect(
          await prisma.studentAcademicRecord.findUnique({
            where: { id: record.id },
          }),
        ).toEqual(pending);
        for (const row of evaluationRows) {
          expect(
            await prisma.evaluationGrade.findUnique({ where: { id: row.id } }),
          ).toEqual(row);
        }

        // Stored zero is a real final/override and must not use the fallback.
        const zero = await prisma.studentAcademicRecord.update({
          where: { id: record.id },
          data: { notaFinal: 0, finalSource: 'OVERRIDE', finalOverride: 0 },
        });
        expect(
          (await get(`/performance/groups/${group.id}`)).body,
        ).toMatchObject({ promedioGeneral: 0, aprobacion: 0, leagueScore: 0 });
        expect(
          await prisma.studentAcademicRecord.findUnique({
            where: { id: record.id },
          }),
        ).toEqual(zero);
      }
    });

    it('keeps detail and ranking stable under concurrent reads and rolls back a failed top-student sync', async () => {
      const school = tenantA.institution.id;
      const grade = await prisma.grade.create({
        data: { institutionId: school, nombre: 'Grado liga C56' },
      });
      const group = await prisma.group.create({
        data: {
          institutionId: school,
          gradeId: grade.id,
          nombre: 'Refuerzo',
          directorId: tenantA.profesor.id,
        },
      });
      const peer = await prisma.group.create({
        data: {
          institutionId: school,
          gradeId: grade.id,
          nombre: 'Sin registros',
        },
      });
      const subject = await prisma.subject.create({
        data: { institutionId: school, nombre: 'Materia liga' },
      });
      const period = await prisma.academicPeriod.create({
        data: {
          institutionId: school,
          nombre: 'P1 liga',
          codigo: 'LIGA-C56',
          estado: 'ACTIVE',
          fechaInicio: new Date('2027-01-01'),
          fechaFin: new Date('2027-12-31'),
        },
      });
      const link = await prisma.groupSubject.create({
        data: {
          groupId: group.id,
          subjectId: subject.id,
          academicPeriodId: period.id,
        },
      });
      const offering = await prisma.academicOffering.create({
        data: {
          groupId: group.id,
          subjectId: subject.id,
          academicPeriodId: period.id,
          groupSubjectId: link.id,
        },
      });
      const student = await prisma.user.create({
        data: {
          institutionId: school,
          nombres: 'Alumno',
          apellidos: 'Ligas C56',
          email: `ligas.c56.${school}@test.edu`,
          password: HASHED_PASSWORD,
          role: 'ESTUDIANTE',
        },
      });
      await prisma.studentGroup.create({
        data: {
          studentId: student.id,
          groupId: group.id,
          academicPeriodId: period.id,
        },
      });
      const record = await prisma.studentAcademicRecord.create({
        data: {
          studentId: student.id,
          groupId: group.id,
          subjectId: subject.id,
          academicOfferingId: offering.id,
          notaFinal: 4,
          progresoMateria: 80,
          inasistenciasJustificadas: 2,
        },
      });
      // Legacy corruption can cross a Subject FK while the Group, student and
      // active period are valid. The foreign subject and its grade stay out.
      const foreignSubject = await prisma.subject.create({
        data: {
          institutionId: tenantB.institution.id,
          nombre: 'Materia reservada ajena C56',
        },
      });
      const foreignLink = await prisma.groupSubject.create({
        data: {
          groupId: group.id,
          subjectId: foreignSubject.id,
          academicPeriodId: period.id,
        },
      });
      const foreignOffering = await prisma.academicOffering.create({
        data: {
          groupId: group.id,
          subjectId: foreignSubject.id,
          academicPeriodId: period.id,
          groupSubjectId: foreignLink.id,
        },
      });
      const foreignRecord = await prisma.studentAcademicRecord.create({
        data: {
          studentId: student.id,
          groupId: group.id,
          subjectId: foreignSubject.id,
          academicOfferingId: foreignOffering.id,
          notaFinal: 10,
          progresoMateria: 100,
        },
      });
      const previous = await prisma.gradePerformance.create({
        data: {
          groupId: group.id,
          academicPeriodId: period.id,
          promedioGeneral: 3,
          aprobacion: 50,
          inasistenciasJustificadas: 4,
          inasistenciasInjustificadas: 0,
          topStudents: {
            create: { fullName: 'Anterior sintético', average: 3, rank: 1 },
          },
        },
      });
      const studentToken = await loginUser(app!, student.email);
      const detail = (groupId = group.id, token = tenantA.secretariaToken) =>
        request(app!.getHttpServer())
          .get(`/performance/groups/${groupId}`)
          .set('Authorization', `Bearer ${token}`);
      const ranking = (token = tenantA.secretariaToken) =>
        request(app!.getHttpServer())
          .get(`/performance/grades/${grade.id}/ranking`)
          .set('Authorization', `Bearer ${token}`);

      // Simultaneous detail/ranking for an existing row and simultaneous first
      // materialization of the peer. A conflict must retry the entire snapshot.
      // Delay only this synthetic first aggregate update so overlapping HTTP
      // requests see the same older snapshot and contend on the root row.
      await prisma.$executeRaw`CREATE FUNCTION rec56_delay_refresh() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF OLD."promedioGeneral" = 3 AND NEW."promedioGeneral" = 4 THEN PERFORM pg_sleep(0.18); END IF; RETURN NEW; END $$`;
      const concurrent = await (async () => {
        try {
          await prisma.$executeRaw`CREATE TRIGGER rec56_delay_refresh BEFORE UPDATE ON "GradePerformance" FOR EACH ROW EXECUTE FUNCTION rec56_delay_refresh()`;
          return await Promise.all([
            detail(),
            ranking(),
            detail(group.id, studentToken),
            detail(peer.id),
          ]);
        } finally {
          await prisma.$executeRaw`DROP TRIGGER IF EXISTS rec56_delay_refresh ON "GradePerformance"`;
          await prisma.$executeRaw`DROP FUNCTION IF EXISTS rec56_delay_refresh()`;
        }
      })();
      const [direct, ranked, own, peerFirst] = concurrent;
      expect([
        direct.status,
        ranked.status,
        own.status,
        peerFirst.status,
      ]).toEqual([200, 200, 200, 200]);
      const expected = {
        promedioGeneral: 4,
        asistenciaPromedio: 80,
        aprobacion: 100,
        reduccionAusencias: 50,
        variacionPromedio: 1,
        variacionAprobacion: 50,
        tendenciaGeneral: 'POSITIVA',
        leagueScore: 83.5,
        metricEvidence: {
          progressSource: 'SUBJECT_PROGRESS',
          progressAverage: 80,
          highestSubjectProgressAverage: 80,
          progressRecordCount: 1,
          academicRecordCount: 1,
          attendanceRate: null,
        },
      };
      expect(direct.body).toMatchObject({
        ...expected,
        mejorAsignatura: subject.nombre,
      });
      expect(JSON.stringify(direct.body)).not.toContain(foreignSubject.nombre);
      expect(own.body).toMatchObject(expected);
      expect(direct.body).not.toHaveProperty('topStudents');
      expect(own.body).not.toHaveProperty('topStudents');
      expect(JSON.stringify(own.body)).not.toContain('Alumno Ligas C56');
      expect(ranked.body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            groupId: group.id,
            score: 83.5,
            hasStats: true,
            metricEvidence: expected.metricEvidence,
          }),
          expect.objectContaining({
            groupId: peer.id,
            hasStats: false,
            metricEvidence: expect.objectContaining({
              progressAverage: null,
              progressRecordCount: 0,
              academicRecordCount: 0,
              attendanceRate: null,
            }),
          }),
        ]),
      );
      expect(
        await prisma.gradePerformance.count({
          where: { groupId: peer.id, academicPeriodId: period.id },
        }),
      ).toBe(1);
      const persisted = async () =>
        prisma.gradePerformance.findUniqueOrThrow({
          where: { id: previous.id },
          include: { topStudents: { orderBy: { rank: 'asc' } } },
        });
      const before = await persisted();
      expect(before.topStudents).toHaveLength(1);
      expect(before.topStudents[0]).toMatchObject({
        fullName: 'Alumno Ligas C56',
        rank: 1,
        average: 4,
      });

      for (let iteration = 0; iteration < 2; iteration++) {
        const [repeat, again] = await Promise.all([
          detail(),
          ranking(studentToken),
        ]);
        expect([repeat.status, again.status]).toEqual([200, 200]);
        expect(repeat.body).toMatchObject(expected);
        expect(again.body).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ groupId: group.id, score: 83.5 }),
          ]),
        );
      }
      // Not just equal scores: full root timestamp and child IDs are unchanged.
      expect(await persisted()).toEqual(before);
      expect((await detail(peer.id, studentToken)).status).toBe(403);
      expect((await detail(group.id, tenantB.secretariaToken)).status).toBe(
        403,
      );
      expect((await ranking(tenantB.secretariaToken)).status).toBe(403);

      // Real write changes one fact; a synthetic child failure rolls back both
      // root and old children. No partial snapshot is announced.
      await prisma.studentAcademicRecord.update({
        where: { id: record.id },
        data: { notaFinal: 3.5 },
      });
      await prisma.$executeRaw`CREATE FUNCTION rec56_fail_top_sync() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."fullName" = 'Alumno Ligas C56' THEN RAISE EXCEPTION 'synthetic league child write failure'; END IF; RETURN NEW; END $$`;
      try {
        await prisma.$executeRaw`CREATE TRIGGER rec56_fail_top_sync BEFORE INSERT ON "PerformanceTopStudent" FOR EACH ROW EXECUTE FUNCTION rec56_fail_top_sync()`;
        expect((await detail()).status).toBe(500);
        expect(await persisted()).toEqual(before);
      } finally {
        await prisma.$executeRaw`DROP TRIGGER IF EXISTS rec56_fail_top_sync ON "PerformanceTopStudent"`;
        await prisma.$executeRaw`DROP FUNCTION IF EXISTS rec56_fail_top_sync()`;
      }
      const changed = await detail();
      expect(changed.status).toBe(200);
      expect(changed.body).toMatchObject({
        promedioGeneral: 3.5,
        variacionPromedio: -0.5,
        variacionAprobacion: 50,
        reduccionAusencias: 50,
        leagueScore: 79,
      });
      const committed = await persisted();
      expect(committed.topStudents).toHaveLength(1);
      expect(committed.topStudents[0].average).toBe(3.5);
      expect((await detail()).body).toMatchObject({
        leagueScore: 79,
        reduccionAusencias: 50,
      });
      expect(await persisted()).toEqual(committed);
      expect(
        await prisma.studentAcademicRecord.findUnique({
          where: { id: foreignRecord.id },
        }),
      ).toEqual(foreignRecord);

      // Removing operational membership must not turn disappearance of all
      // source rows into a perfect absence reduction. Academic history stays.
      const sourceBeforeWithdrawal =
        await prisma.studentAcademicRecord.findUniqueOrThrow({
          where: { id: record.id },
        });
      await prisma.studentGroup.updateMany({
        where: {
          studentId: student.id,
          groupId: group.id,
          academicPeriodId: period.id,
        },
        data: { status: 'WITHDRAWN', endedAt: new Date() },
      });
      const empty = await detail();
      expect(empty.status).toBe(200);
      expect(empty.body).toMatchObject({
        inasistenciasJustificadas: null,
        inasistenciasInjustificadas: null,
        reduccionAusencias: null,
        leagueScore: 0,
        metricEvidence: {
          progressSource: 'SUBJECT_PROGRESS',
          progressAverage: null,
          highestSubjectProgressAverage: null,
          progressRecordCount: 0,
          academicRecordCount: 0,
          attendanceRate: null,
        },
      });
      expect((await ranking()).body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            groupId: group.id,
            score: 0,
            hasStats: false,
            metricEvidence: empty.body.metricEvidence,
          }),
        ]),
      );
      expect((await detail(group.id, studentToken)).status).toBe(403);
      expect(
        await prisma.studentAcademicRecord.findUniqueOrThrow({
          where: { id: record.id },
        }),
      ).toEqual(sourceBeforeWithdrawal);
      expect(
        await prisma.studentAcademicRecord.findUniqueOrThrow({
          where: { id: foreignRecord.id },
        }),
      ).toEqual(foreignRecord);
    });
  });

  describe('P0 academic catalog deletion preserves history', () => {
    it('preserves enrollment, notes and archived content on DELETE; only unused configuration is disposable', async () => {
      const school = tenantA.institution.id;
      const grade = await prisma.grade.create({
        data: { institutionId: school, nombre: 'Décimo historial' },
      });
      const group = await prisma.group.create({
        data: { institutionId: school, gradeId: grade.id, nombre: 'Histórico' },
      });
      const unused = await prisma.group.create({
        data: { institutionId: school, gradeId: grade.id, nombre: 'Sin uso' },
      });
      const subject = await prisma.subject.create({
        data: { institutionId: school, nombre: 'Materia histórica' },
      });
      const period = await prisma.academicPeriod.create({
        data: {
          institutionId: school,
          nombre: 'P1',
          codigo: 'P1',
          estado: 'ACTIVE',
          fechaInicio: new Date('2026-01-01'),
          fechaFin: new Date('2026-12-31'),
        },
      });
      const student = await prisma.user.create({
        data: {
          institutionId: school,
          nombres: 'Estudiante',
          apellidos: 'Historial',
          email: 'historial@test.edu',
          password: HASHED_PASSWORD,
          role: 'ESTUDIANTE',
        },
      });
      const studentGroup = await prisma.studentGroup.create({
        data: {
          studentId: student.id,
          groupId: group.id,
          academicPeriodId: period.id,
        },
      });
      const record = await prisma.studentAcademicRecord.create({
        data: {
          studentId: student.id,
          groupId: group.id,
          subjectId: subject.id,
          notaFinal: 4.7,
        },
      });
      const syllabus = await prisma.syllabus.create({
        data: {
          groupId: group.id,
          teacherId: tenantA.profesor.id,
          subjectId: subject.id,
          title: 'Temario archivado',
          status: 'ARCHIVADO',
        },
      });
      const material = await prisma.studyMaterial.create({
        data: {
          groupId: group.id,
          teacherId: tenantA.profesor.id,
          subjectId: subject.id,
          title: 'Material retirado',
          deletedAt: new Date(),
        },
      });
      const recovery = await prisma.recoveryRequest.create({
        data: {
          studentId: student.id,
          teacherId: tenantA.profesor.id,
          groupId: group.id,
          subjectId: subject.id,
          reason: 'Historial de recuperación',
          deletedAt: new Date(),
        },
      });
      const deleteAs = (path: string, token = tenantA.secretariaToken) =>
        request(app.getHttpServer())
          .delete('/academic/' + path)
          .set('Authorization', 'Bearer ' + token);

      const denied = await deleteAs(
        'groups/' + group.id,
        tenantB.secretariaToken,
      );
      const teacherDenied = await deleteAs(
        'groups/' + group.id,
        tenantA.profesorToken,
      );
      const noticesBefore = await prisma.notification.count({
        where: { userId: student.id },
      });
      const groupResult = await deleteAs('groups/' + group.id);
      const gradeResult = await deleteAs('grades/' + grade.id);
      const noticesAfter = await prisma.notification.count({
        where: { userId: student.id },
      });

      // Record all outcomes so the same assertion exposes the actual baseline loss.
      expect({
        otherSchool: denied.status,
        teacher: teacherDenied.status,
        group: groupResult.status,
        grade: gradeResult.status,
        gradeRetained: Boolean(
          await prisma.grade.findUnique({ where: { id: grade.id } }),
        ),
        groupRetained: Boolean(
          await prisma.group.findUnique({ where: { id: group.id } }),
        ),
        enrollmentRetained: Boolean(
          await prisma.studentGroup.findUnique({
            where: { id: studentGroup.id },
          }),
        ),
        notesRetained: (
          await prisma.studentAcademicRecord.findUnique({
            where: { id: record.id },
          })
        )?.notaFinal,
        syllabusRetained: (
          await prisma.syllabus.findUnique({ where: { id: syllabus.id } })
        )?.status,
        archivedMaterialRetained: Boolean(
          await prisma.studyMaterial.findUnique({ where: { id: material.id } }),
        ),
        archivedRecoveryRetained: Boolean(
          await prisma.recoveryRequest.findUnique({
            where: { id: recovery.id },
          }),
        ),
        notices: noticesAfter - noticesBefore,
      }).toEqual({
        otherSchool: 404,
        teacher: 403,
        group: 409,
        grade: 409,
        gradeRetained: true,
        groupRetained: true,
        enrollmentRetained: true,
        notesRetained: 4.7,
        syllabusRetained: 'ARCHIVADO',
        archivedMaterialRetained: true,
        archivedRecoveryRetained: true,
        notices: 0,
      });
      expect(groupResult.body.message).toContain('historial');
      expect(gradeResult.body.message).toContain('grupos');
      // Even obsolete/deleted enrollment remains an academic record.
      await prisma.studentGroup.update({
        where: { id: studentGroup.id },
        data: {
          deletedAt: new Date(),
          status: 'WITHDRAWN',
          endedAt: new Date(),
        },
      });
      expect((await deleteAs('groups/' + group.id)).status).toBe(409);
      expect((await deleteAs('groups/' + unused.id)).status).toBe(200);
      expect((await deleteAs('groups/' + unused.id)).status).toBe(404);
      const emptyGrade = await prisma.grade.create({
        data: { institutionId: school, nombre: 'Grado sin uso' },
      });
      expect((await deleteAs('grades/' + emptyGrade.id)).status).toBe(200);
      expect(
        await prisma.grade.findUnique({ where: { id: emptyGrade.id } }),
      ).toBeNull();
      const audits = await prisma.auditLog.findMany({
        where: {
          institutionId: school,
          action: 'DELETE',
          tableName: { in: ['Grade', 'Group'] },
        },
      });
      expect(
        audits.map((row) => [row.tableName, row.recordId, row.userId]).sort(),
      ).toEqual([
        ['Grade', String(emptyGrade.id), tenantA.secretaria.id],
        ['Group', String(unused.id), tenantA.secretaria.id],
      ]);
    });
    it('blocks each foreign key independently, including inactive content and direct database deletes', async () => {
      const institutionId = tenantA.institution.id;
      const grade = await prisma.grade.create({
        data: { institutionId, nombre: 'Grado de prueba' },
      });
      const period = await prisma.academicPeriod.create({
        data: {
          institutionId,
          nombre: 'P1 histórico',
          codigo: 'P1',
          estado: 'CLOSED',
          fechaInicio: new Date('2026-01-01'),
          fechaFin: new Date('2026-03-31'),
        },
      });
      const subject = await prisma.subject.create({
        data: { institutionId, nombre: 'Ciencias' },
      });
      const student = await prisma.user.create({
        data: {
          institutionId,
          nombres: 'Alumno',
          apellidos: 'Sintético',
          email: 'catalog-test@test.edu',
          password: HASHED_PASSWORD,
          role: 'ESTUDIANTE',
        },
      });
      const groups = await seedCatalogDependencies(prisma, {
        institutionId,
        gradeId: grade.id,
        periodId: period.id,
        subjectId: subject.id,
        studentId: student.id,
        teacherId: tenantA.profesor.id,
      });
      expect(groups).toHaveLength(14);
      for (const { groupId, table } of groups) {
        const response = await request(app.getHttpServer())
          .delete('/academic/groups/' + groupId)
          .set('Authorization', 'Bearer ' + tenantA.secretariaToken);
        expect({ table, status: response.status }).toEqual({
          table,
          status: 409,
        });
        await expect(
          prisma.group.delete({ where: { id: groupId } }),
        ).rejects.toHaveProperty('code', 'P2003');
        expect(
          await prisma.group.findUnique({ where: { id: groupId } }),
        ).not.toBeNull();
      }
      await expect(
        prisma.grade.delete({ where: { id: grade.id } }),
      ).rejects.toHaveProperty('code', 'P2003');
      expect(await prisma.group.count({ where: { gradeId: grade.id } })).toBe(
        14,
      );
      expect(
        await prisma.auditLog.count({
          where: {
            institutionId,
            action: 'DELETE',
            tableName: { in: ['Group', 'Grade'] },
          },
        }),
      ).toBe(0);
    });

    it('uses the target institution for platform catalog operations; eliminate unused structure explicitly before deleting an empty school', async () => {
      const school = await prisma.institution.create({
        data: {
          nombre: 'Colegio vacío sintético',
          slug: 'empty-school-catalog',
        },
      });
      const grade = await prisma.grade.create({
        data: { institutionId: school.id, nombre: 'Grado vacío' },
      });
      const first = await prisma.group.create({
        data: {
          institutionId: school.id,
          gradeId: grade.id,
          nombre: 'Grupo vacío',
        },
      });
      const second = await prisma.group.create({
        data: {
          institutionId: school.id,
          gradeId: grade.id,
          nombre: 'Otro vacío',
        },
      });
      const platform = await prisma.user.create({
        data: {
          nombres: 'Admin',
          apellidos: 'Sintético',
          email: 'platform-catalog@test.edu',
          password: HASHED_PASSWORD,
          role: 'SUPER_ADMIN',
        },
      });
      const token = await loginUser(app, platform.email);
      const deleteAs = (path: string, auth = token) =>
        request(app.getHttpServer())
          .delete(path)
          .set('Authorization', 'Bearer ' + auth);
      expect(
        (
          await deleteAs(
            '/academic/groups/' + first.id,
            tenantA.secretariaToken,
          )
        ).status,
      ).toBe(404);
      expect((await deleteAs('/academic/grades/' + grade.id)).status).toBe(409);
      expect((await deleteAs('/academic/groups/' + first.id)).status).toBe(200);
      expect(
        await prisma.auditLog.findFirst({
          where: {
            tableName: 'Group',
            recordId: String(first.id),
            institutionId: school.id,
            userId: platform.id,
            action: 'DELETE',
          },
        }),
      ).not.toBeNull();
      expect(
        await prisma.group.findUnique({ where: { id: second.id } }),
      ).not.toBeNull();
      expect(
        (
          await deleteAs(
            '/institutions/' + school.publicId,
            tenantA.secretariaToken,
          )
        ).status,
      ).toBe(403);
      // Empty configuration is not an implicit cascade. Explicitly remove
      // the remaining unused group and grade before the school itself.
      const removeSchool = () =>
        deleteAs('/institutions/' + school.publicId).send({
          confirmationName: school.nombre,
        });
      expect((await removeSchool()).status).toBe(409);
      expect(
        await prisma.grade.findUnique({ where: { id: grade.id } }),
      ).not.toBeNull();
      expect(
        await prisma.group.findUnique({ where: { id: second.id } }),
      ).not.toBeNull();
      expect((await deleteAs('/academic/groups/' + second.id)).status).toBe(
        200,
      );
      expect((await deleteAs('/academic/grades/' + grade.id)).status).toBe(200);
      expect((await removeSchool()).status).toBe(200);
      expect(
        await prisma.institution.findUnique({ where: { id: school.id } }),
      ).toBeNull();
      expect(
        await prisma.institution.findUnique({
          where: { id: tenantA.institution.id },
        }),
      ).not.toBeNull();
      expect(
        await prisma.institution.findUnique({
          where: { id: tenantB.institution.id },
        }),
      ).not.toBeNull();
    });

    it('rolls back an otherwise valid group deletion if the audit write fails', async () => {
      const institutionId = tenantA.institution.id;
      const grade = await prisma.grade.create({
        data: { institutionId, nombre: 'Grado auditoría' },
      });
      const group = await prisma.group.create({
        data: { institutionId, gradeId: grade.id, nombre: 'Grupo auditoría' },
      });
      const remove = () =>
        request(app.getHttpServer())
          .delete('/academic/groups/' + group.id)
          .set('Authorization', 'Bearer ' + tenantA.secretariaToken);
      await prisma.$executeRaw`CREATE FUNCTION rec38_fail_catalog_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."tableName"='Group' AND NEW.action='DELETE' THEN RAISE EXCEPTION 'synthetic catalog audit failure'; END IF; RETURN NEW; END $$`;
      try {
        await prisma.$executeRaw`CREATE TRIGGER rec38_fail_catalog_audit BEFORE INSERT ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION rec38_fail_catalog_audit()`;
        expect((await remove()).status).toBe(500);
        expect(
          await prisma.group.findUnique({ where: { id: group.id } }),
        ).not.toBeNull();
        expect(
          await prisma.auditLog.count({
            where: {
              tableName: 'Group',
              recordId: String(group.id),
              action: 'DELETE',
            },
          }),
        ).toBe(0);
      } finally {
        await prisma.$executeRaw`DROP TRIGGER IF EXISTS rec38_fail_catalog_audit ON "AuditLog"`;
        await prisma.$executeRaw`DROP FUNCTION rec38_fail_catalog_audit()`;
      }
      expect((await remove()).status).toBe(200);
      expect(
        await prisma.group.findUnique({ where: { id: group.id } }),
      ).toBeNull();
      expect(
        await prisma.auditLog.count({
          where: {
            tableName: 'Group',
            recordId: String(group.id),
            action: 'DELETE',
          },
        }),
      ).toBe(1);
    });

    it('serializes racing new group dependencies and grade membership without losing data', async () => {
      const institutionId = tenantA.institution.id;
      const grade = await prisma.grade.create({
        data: { institutionId, nombre: 'Carrera' },
      });
      const group = await prisma.group.create({
        data: { institutionId, gradeId: grade.id, nombre: 'Carrera grupo' },
      });
      const subject = await prisma.subject.create({
        data: { institutionId, nombre: 'Materia carrera' },
      });
      const grade2 = await prisma.grade.create({
        data: { institutionId, nombre: 'Carrera grado' },
      });
      const deleteAs = (path: string) =>
        request(app.getHttpServer())
          .delete('/academic/' + path)
          .set('Authorization', 'Bearer ' + tenantA.secretariaToken)
          .then((r) => r);
      const waitForRowLock = async (table: string) => {
        for (let i = 0; i < 100; i++) {
          const [state] = await prisma.$queryRaw<{ waiting: boolean }[]>`
            SELECT EXISTS(SELECT 1 FROM pg_stat_activity
              WHERE datname=current_database() AND wait_event_type='Lock'
                AND query LIKE ${'%SELECT id FROM "' + table + '"%FOR UPDATE%'}) AS waiting`;
          if (state.waiting) return;
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
        throw new Error('No se observó el bloqueo de la fila ' + table);
      };
      // A writer already holding an FK key-share lock must commit first.
      // The API's next statement then sees the newly committed child.
      for (const kind of ['Group', 'Grade'] as const) {
        let release!: () => void;
        let acquired!: () => void;
        const held = new Promise<void>((resolve) => {
          acquired = resolve;
        });
        const allowCommit = new Promise<void>((resolve) => {
          release = resolve;
        });
        const writer = prisma.$transaction(
          async (tx) => {
            if (kind === 'Group') {
              await tx.groupSubject.create({
                data: { groupId: group.id, subjectId: subject.id },
              });
            } else {
              await tx.group.create({
                data: {
                  institutionId,
                  gradeId: grade2.id,
                  nombre: 'Nuevo grupo concurrente',
                },
              });
            }
            acquired();
            await allowCommit;
          },
          { timeout: 15000 },
        );
        await held;
        const deleting = deleteAs(
          kind === 'Group' ? 'groups/' + group.id : 'grades/' + grade2.id,
        );
        try {
          await waitForRowLock(kind);
        } finally {
          release();
          await writer;
        }
        expect((await deleting).status).toBe(409);
      }
      expect(
        await prisma.groupSubject.findFirst({
          where: { groupId: group.id, subjectId: subject.id },
        }),
      ).not.toBeNull();
      expect(await prisma.group.count({ where: { gradeId: grade2.id } })).toBe(
        1,
      );

      // Opposite ordering: once the unused group is deleted, a racing SQL
      // writer cannot create an orphan (FK rejects after delete commits).
      const empty = await prisma.group.create({
        data: { institutionId, gradeId: grade.id, nombre: 'Vacío concurrente' },
      });
      let release!: () => void;
      let acquired!: () => void;
      const held = new Promise<void>((resolve) => {
        acquired = resolve;
      });
      const commit = new Promise<void>((resolve) => {
        release = resolve;
      });
      const deleter = prisma.$transaction(
        async (tx) => {
          await tx.group.delete({ where: { id: empty.id } });
          acquired();
          await commit;
        },
        { timeout: 15000 },
      );
      await held;
      // Register rejection handler before allowing commit.
      const insertion = prisma.groupSubject.create({
        data: { groupId: empty.id, subjectId: subject.id },
      });
      const rejected = expect(insertion).rejects.toHaveProperty(
        'code',
        'P2003',
      );
      try {
        // PostgreSQL's FK check waits for the deleting transaction.
        let waiting = false;
        for (let i = 0; i < 100; i++) {
          const [state] = await prisma.$queryRaw<
            { waiting: boolean }[]
          >`SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%INSERT%GroupSubject%') AS waiting`;
          if (state.waiting) {
            waiting = true;
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
        expect(waiting).toBe(true);
      } finally {
        release();
        await deleter;
        await rejected;
      }
      expect(
        await prisma.group.findUnique({ where: { id: empty.id } }),
      ).toBeNull();
      expect(
        await prisma.groupSubject.count({ where: { groupId: empty.id } }),
      ).toBe(0);
    });
  });

  describe('P0 teacher directory and operational permissions', () => {
    async function teacherCurriculumFixture() {
      const school = tenantA.institution.id;
      const grade = await prisma.grade.create({
        data: { institutionId: school, nombre: 'Décimo' },
      });
      const group = await prisma.group.create({
        data: { institutionId: school, gradeId: grade.id, nombre: '10A' },
      });
      const retiredGroup = await prisma.group.create({
        data: { institutionId: school, gradeId: grade.id, nombre: '10B' },
      });
      const period = await prisma.academicPeriod.create({
        data: {
          institutionId: school,
          nombre: 'P1',
          codigo: 'P1',
          estado: 'ACTIVE',
          fechaInicio: new Date('2026-01-01'),
          fechaFin: new Date('2026-12-31'),
        },
      });
      const subjects = await prisma.subject.createManyAndReturn({
        data: ['Vigente', 'Retirada', 'Sin vínculo', 'Archivada'].map(
          (nombre) => ({ institutionId: school, nombre }),
        ),
      });
      const active = subjects.find((s) => s.nombre === 'Vigente')!;
      const retired = subjects.find((s) => s.nombre === 'Retirada')!;
      const missing = subjects.find((s) => s.nombre === 'Sin vínculo')!;
      const archived = subjects.find((s) => s.nombre === 'Archivada')!;
      await prisma.subject.update({
        where: { id: archived.id },
        data: { deletedAt: new Date() },
      });
      const link = await prisma.groupSubject.create({
        data: {
          groupId: group.id,
          subjectId: active.id,
          academicPeriodId: period.id,
        },
      });
      const inactive = await prisma.groupSubject.create({
        data: {
          groupId: retiredGroup.id,
          subjectId: retired.id,
          academicPeriodId: period.id,
          isActive: false,
        },
      });
      await prisma.groupSubject.create({
        data: {
          groupId: group.id,
          subjectId: archived.id,
          academicPeriodId: period.id,
        },
      });
      const activeOffer = await prisma.academicOffering.create({
        data: {
          groupId: group.id,
          subjectId: active.id,
          academicPeriodId: period.id,
          groupSubjectId: link.id,
        },
      });
      const staleOffer = await prisma.academicOffering.create({
        data: {
          groupId: retiredGroup.id,
          subjectId: retired.id,
          academicPeriodId: period.id,
          groupSubjectId: inactive.id,
          isActive: true,
        },
      });
      const staleAssignment = await prisma.teacherAssignment.create({
        data: {
          teacherId: tenantA.profesor.id,
          groupId: retiredGroup.id,
          subjectId: retired.id,
          academicOfferingId: staleOffer.id,
        },
      });
      await prisma.teacherOfferingAssignment.create({
        data: {
          teacherId: tenantA.profesor.id,
          academicOfferingId: staleOffer.id,
        },
      });
      const validAssignment = await prisma.teacherAssignment.create({
        data: {
          teacherId: tenantA.profesor.id,
          groupId: group.id,
          subjectId: active.id,
          academicOfferingId: activeOffer.id,
        },
      });
      await prisma.teacherOfferingAssignment.create({
        data: {
          teacherId: tenantA.profesor.id,
          academicOfferingId: activeOffer.id,
        },
      });
      await prisma.teacherAssignment.createMany({
        data: [
          {
            teacherId: tenantA.profesor.id,
            groupId: group.id,
            subjectId: missing.id,
          },
          {
            teacherId: tenantA.profesor.id,
            groupId: group.id,
            subjectId: archived.id,
          },
          {
            teacherId: tenantB.profesor.id,
            groupId: group.id,
            subjectId: active.id,
          },
          {
            teacherId: tenantA.secretaria.id,
            groupId: group.id,
            subjectId: active.id,
          },
        ],
      });
      return {
        school,
        group,
        retiredGroup,
        active,
        retired,
        missing,
        period,
        activeOffer,
        staleOffer,
        staleAssignment,
        validAssignment,
      };
    }

    it('P0 teacher directory: summary counts only operational tenant-owned curriculum', async () => {
      const f = await teacherCurriculumFixture();
      const response = await request(app.getHttpServer())
        .get('/academic/teachers/load-summary')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      expect(response.status).toBe(200);
      expect(response.body).toEqual([
        {
          teacherId: tenantA.profesor.id,
          teacherName: 'Docente A',
          assignmentCount: 1,
        },
      ]);
      const fromOther = await request(app.getHttpServer())
        .get('/academic/teachers/load-summary')
        .set('Authorization', `Bearer ${tenantB.secretariaToken}`);
      expect(fromOther.body).toEqual([]);
      expect(
        (
          await request(app.getHttpServer())
            .get('/academic/teachers/load-summary')
            .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        ).status,
      ).toBe(403);
      expect(
        await prisma.teacherAssignment.findUnique({
          where: { id: f.staleAssignment.id },
        }),
      ).toEqual(f.staleAssignment);
    });

    it('P0 teacher directory: teacher cannot read stale curriculum but secretary can identify/remove it', async () => {
      const f = await teacherCurriculumFixture();
      const get = (token: string) =>
        request(app.getHttpServer())
          .get(`/academic/teachers/${tenantA.profesor.id}/assignments`)
          .set('Authorization', `Bearer ${token}`);
      const teacher = await get(tenantA.profesorToken);
      expect(teacher.status).toBe(200);
      expect(teacher.body.map((a: { id: number }) => a.id)).toEqual([
        f.validAssignment.id,
      ]);
      const admin = await get(tenantA.secretariaToken);
      expect(admin.status).toBe(200);
      expect(admin.body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: f.validAssignment.id,
            curriculumActive: true,
          }),
          expect.objectContaining({
            id: f.staleAssignment.id,
            curriculumActive: false,
          }),
        ]),
      );
      const denied = await request(app.getHttpServer())
        .get(`/academic/groups/${f.retiredGroup.id}/offerings`)
        .set('Authorization', `Bearer ${tenantA.profesorToken}`);
      expect(denied.status).toBe(403);
      expect(
        (
          await request(app.getHttpServer())
            .get(`/academic/offerings/${f.staleOffer.id}`)
            .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        ).status,
      ).toBe(403);
      expect(
        (
          await request(app.getHttpServer())
            .get(`/academic/groups/${f.group.id}/offerings`)
            .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        ).status,
      ).toBe(200);
      const offerings = await request(app.getHttpServer())
        .get(`/academic/teachers/${tenantA.profesor.id}/offerings`)
        .set('Authorization', `Bearer ${tenantA.profesorToken}`);
      expect(offerings.status).toBe(200);
      expect(
        offerings.body.map(
          (row: { academicOfferingId: number }) => row.academicOfferingId,
        ),
      ).toEqual([f.activeOffer.id]);
      expect(
        offerings.body.some(
          (row: { academicOfferingId: number }) =>
            row.academicOfferingId === f.staleOffer.id,
        ),
      ).toBe(false);
      const staleOnly = await prisma.user.create({
        data: {
          institutionId: f.school,
          nombres: 'Docente',
          apellidos: 'Retirado',
          email: 'stale-only@test.edu',
          password: HASHED_PASSWORD,
          role: 'PROFESOR',
        },
      });
      await prisma.teacherAssignment.create({
        data: {
          teacherId: staleOnly.id,
          groupId: f.retiredGroup.id,
          subjectId: f.retired.id,
          academicOfferingId: f.staleOffer.id,
        },
      });
      await prisma.teacherOfferingAssignment.create({
        data: { teacherId: staleOnly.id, academicOfferingId: f.staleOffer.id },
      });
      const staleToken = await loginUser(app, staleOnly.email);
      const empty = await request(app.getHttpServer())
        .get(`/academic/teachers/${staleOnly.id}/offerings`)
        .set('Authorization', `Bearer ${staleToken}`);
      expect(empty.status).toBe(200);
      expect(empty.body).toEqual([]);
      expect(
        await prisma.teacherAssignment.findUnique({
          where: { id: f.staleAssignment.id },
        }),
      ).toEqual(f.staleAssignment);
    });

    it('P0 stale curriculum: horarios, desempeño y observaciones no confían en vínculo retirado', async () => {
      const f = await teacherCurriculumFixture();
      const student = await prisma.user.create({
        data: {
          institutionId: f.school,
          nombres: 'Alumno',
          apellidos: 'Actual',
          email: 'stale-curriculum-student@test.edu',
          password: HASHED_PASSWORD,
          role: 'ESTUDIANTE',
        },
      });
      await prisma.studentGroup.create({
        data: {
          studentId: student.id,
          groupId: f.retiredGroup.id,
          academicPeriodId: f.period.id,
        },
      });
      const auth = `Bearer ${tenantA.profesorToken}`;
      const paths = [
        `/schedule/groups/${f.retiredGroup.id}/entries`,
        `/performance/groups/${f.retiredGroup.id}`,
        `/communication/feedback/group/${f.retiredGroup.id}`,
        `/communication/feedback/student/${student.id}`,
      ];
      const reads = await Promise.all(
        paths.map((path) =>
          request(app.getHttpServer()).get(path).set('Authorization', auth),
        ),
      );
      const write = await request(app.getHttpServer())
        .post('/communication/feedback')
        .set('Authorization', auth)
        .send({
          studentId: student.id,
          groupId: f.retiredGroup.id,
          subjectId: f.retired.id,
          title: 'No autorizado',
          content: 'Prueba sintética',
        });
      expect([...reads.map((r) => r.status), write.status]).toEqual([
        403, 403, 403, 403, 403,
      ]);
      expect(
        await prisma.feedback.count({ where: { studentId: student.id } }),
      ).toBe(0);
      const historical = await prisma.feedback.create({
        data: {
          teacherId: tenantA.profesor.id,
          studentId: student.id,
          groupId: f.retiredGroup.id,
          subjectId: f.retired.id,
          title: 'Histórico',
          content: 'Conservar',
        },
      });
      const edited = await request(app.getHttpServer())
        .patch(`/communication/feedback/${historical.id}`)
        .set('Authorization', auth)
        .send({ title: 'Intento' });
      const removed = await request(app.getHttpServer())
        .delete(`/communication/feedback/${historical.id}`)
        .set('Authorization', auth);
      expect([edited.status, removed.status]).toEqual([403, 403]);
      expect(
        await prisma.feedback.findUnique({ where: { id: historical.id } }),
      ).toEqual(historical);

      expect(
        (
          await request(app.getHttpServer())
            .get(`/schedule/groups/${f.group.id}/entries`)
            .set('Authorization', auth)
        ).status,
      ).toBe(200);
      expect(
        (
          await request(app.getHttpServer())
            .get(`/performance/groups/${f.group.id}`)
            .set('Authorization', auth)
        ).status,
      ).toBe(200);
    });

    it('P0 stale curriculum: actividad de Secretaría no filtra otros colegios ni estudiantes', async () => {
      const f = await teacherCurriculumFixture();
      const student = await prisma.user.create({
        data: {
          institutionId: f.school,
          nombres: 'Alumno',
          apellidos: 'Privado',
          email: 'feed-student@test.edu',
          password: HASHED_PASSWORD,
          role: 'ESTUDIANTE',
        },
      });
      const studentToken = await loginUser(app, student.email);
      const get = (token: string) =>
        request(app.getHttpServer())
          .get('/communication/activity-feed?limit=20')
          .set('Authorization', `Bearer ${token}`);
      const feed = await get(tenantA.secretariaToken);
      expect(feed.status).toBe(200);
      const assignments = feed.body
        .filter((row: { type: string }) => row.type === 'TEACHER_ASSIGNED')
        .map((row: { description: string }) => row.description);
      expect(assignments).toEqual(['Docente A asignado a 10A — Vigente']);
      expect((await get(studentToken)).status).toBe(403);
      expect((await get(tenantA.profesorToken)).status).toBe(403);
      expect(
        (
          await request(app.getHttpServer())
            .get('/communication/activity-feed?limit=0')
            .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        ).status,
      ).toBe(400);
    });

    it('P0 teacher directory: top eight consumes bounded response for 1050 assignments', async () => {
      const school = tenantA.institution.id;
      const grade = await prisma.grade.create({
        data: { institutionId: school, nombre: 'Escala carga' },
      });
      const groups = await prisma.group.createManyAndReturn({
        data: Array.from({ length: 10 }, (_, i) => ({
          institutionId: school,
          gradeId: grade.id,
          nombre: `G${i}`,
        })),
      });
      const subject = await prisma.subject.create({
        data: { institutionId: school, nombre: 'M' },
      });
      const teachers = await prisma.user.createManyAndReturn({
        data: Array.from({ length: 105 }, (_, i) => ({
          institutionId: school,
          nombres: 'Docente',
          apellidos: `Carga ${i}`,
          email: `carga-${i}@test.edu`,
          role: 'PROFESOR' as const,
          password: HASHED_PASSWORD,
        })),
      });
      await prisma.groupSubject.createMany({
        data: groups.map((g) => ({ groupId: g.id, subjectId: subject.id })),
      });
      await prisma.teacherAssignment.createMany({
        data: teachers.flatMap((t) =>
          groups.map((g) => ({
            teacherId: t.id,
            groupId: g.id,
            subjectId: subject.id,
          })),
        ),
      });
      const requestSummary = (limit?: number) =>
        request(app.getHttpServer())
          .get(
            '/academic/teachers/load-summary' +
              (limit ? `?limit=${limit}` : ''),
          )
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      const start = Date.now();
      const top = await requestSummary(8);
      const elapsed = Date.now() - start;
      expect(top.status).toBe(200);
      expect(top.body).toHaveLength(8);
      expect(
        top.body.map((row: { teacherId: number }) => row.teacherId),
      ).toEqual(
        teachers
          .map((t) => t.id)
          .sort((a, b) => a - b)
          .slice(0, 8),
      );
      expect(
        top.body.every(
          (row: { assignmentCount: number }) => row.assignmentCount === 10,
        ),
      ).toBe(true);
      const full = await requestSummary();
      expect(full.status).toBe(200);
      expect(full.body).toHaveLength(105);
      console.log(
        `teacher summary 1050 assignments: top 8 ${elapsed}ms, ${Buffer.byteLength(top.text)} bytes; compatible unbounded ${Buffer.byteLength(full.text)} bytes`,
      );
    });

    it('P0 teacher directory: summary top limit is validated and stable, no unassigned teacher rows', async () => {
      const f = await teacherCurriculumFixture();
      const extra = await prisma.user.create({
        data: {
          institutionId: f.school,
          nombres: 'Otro',
          apellidos: 'Docente',
          email: 'otro-docente@test.edu',
          password: HASHED_PASSWORD,
          role: 'PROFESOR',
        },
      });
      await prisma.teacherAssignment.create({
        data: {
          teacherId: extra.id,
          groupId: f.group.id,
          subjectId: f.active.id,
        },
      });
      const call = (query: string) =>
        request(app.getHttpServer())
          .get('/academic/teachers/load-summary' + query)
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      expect((await call('?limit=1')).body).toEqual([
        {
          teacherId: tenantA.profesor.id,
          teacherName: 'Docente A',
          assignmentCount: 1,
        },
      ]);
      for (const invalid of [
        '?limit=0',
        '?limit=101',
        '?limit=x',
        '?limit=1.2',
        '?unknown=1',
      ])
        expect((await call(invalid)).status).toBe(400);
    });
  });

  describe('Matrícula actual y directorio escolar seguro', () => {
    async function enrollmentFixture() {
      const school = tenantA.institution.id;
      const grade = await prisma.grade.create({
        data: { institutionId: school, nombre: 'Décimo' },
      });
      const [first, second] = await Promise.all(
        ['10A', '10B'].map((nombre) =>
          prisma.group.create({
            data: { institutionId: school, gradeId: grade.id, nombre },
          }),
        ),
      );
      const otherGrade = await prisma.grade.create({
        data: { institutionId: tenantB.institution.id, nombre: 'Otro' },
      });
      const other = await prisma.group.create({
        data: {
          institutionId: tenantB.institution.id,
          gradeId: otherGrade.id,
          nombre: 'Otro',
        },
      });
      const period = async (codigo: string, estado: 'ACTIVE' | 'CLOSED') =>
        prisma.academicPeriod.create({
          data: {
            institutionId: school,
            nombre: codigo,
            codigo,
            estado,
            fechaInicio: new Date('2026-01-01'),
            fechaFin: new Date('2026-12-31'),
          },
        });
      const past = await period('pasado', 'CLOSED');
      const active = await period('actual', 'ACTIVE');
      const student = await prisma.user.create({
        data: {
          institutionId: school,
          nombres: 'Zaira',
          apellidos: 'Histórica',
          email: `zaira.${school}@test.edu`,
          password: HASHED_PASSWORD,
          role: 'ESTUDIANTE',
        },
      });
      const history = await prisma.studentGroup.create({
        data: {
          studentId: student.id,
          groupId: first.id,
          academicPeriodId: past.id,
          status: 'CLOSED',
          endedAt: new Date('2026-06-30'),
        },
      });
      const put = (groupId: number) =>
        request(app.getHttpServer())
          .put(`/academic/students/${student.id}/group`)
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
          .send({ groupId });
      const get = () =>
        request(app.getHttpServer())
          .get(`/academic/students/${student.id}/group`)
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      const remove = () =>
        request(app.getHttpServer())
          .delete(`/academic/students/${student.id}/group`)
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      const current = () =>
        prisma.studentGroup.findMany({
          where: {
            studentId: student.id,
            academicPeriodId: active.id,
            status: 'ACTIVE',
            deletedAt: null,
            endedAt: null,
          },
        });
      return {
        school,
        first,
        second,
        other,
        past,
        active,
        student,
        history,
        put,
        get,
        remove,
        current,
      };
    }
    it('ignora el historial cerrado y asigna en el período actual', async () => {
      const f = await enrollmentFixture();
      const before = await f.get();
      expect(before.status).toBe(200);
      expect(
        before.text === '' ||
          before.body === null ||
          Object.keys(before.body).length === 0,
      ).toBe(true);
      const assigned = await f.put(f.second.id);
      expect(assigned.status).toBe(200);
      expect(assigned.body.academicPeriodId).toBe(f.active.id);
      expect((await f.get()).body.groupId).toBe(f.second.id);
      expect(
        await prisma.studentGroup.findUnique({ where: { id: f.history.id } }),
      ).toEqual(f.history);
    });
    it('cambia de grupo sin eliminar previamente y conserva la matrícula si el destino es inválido', async () => {
      const f = await enrollmentFixture();
      const old = await prisma.studentGroup.create({
        data: {
          studentId: f.student.id,
          groupId: f.first.id,
          academicPeriodId: f.active.id,
        },
      });
      expect((await f.put(f.other.id)).status).toBe(403);
      expect((await f.current()).map((x) => x.id)).toEqual([old.id]);
      const moved = await f.put(f.second.id);
      expect(moved.status).toBe(200);
      expect((await f.current()).map((x) => x.groupId)).toEqual([f.second.id]);
      const previous = await prisma.studentGroup.findUnique({
        where: { id: old.id },
      });
      expect(previous).toMatchObject({
        status: 'WITHDRAWN',
        endedAt: expect.any(Date),
      });
      expect(
        await prisma.studentGroup.findUnique({ where: { id: f.history.id } }),
      ).toEqual(f.history);
      const returned = await f.put(f.first.id);
      expect(returned.status).toBe(200);
      expect(returned.body.id).toBe(old.id);
      expect((await f.current()).map((x) => x.id)).toEqual([old.id]);
    });
    it('retira únicamente la matrícula activa sin tocar el historial', async () => {
      const f = await enrollmentFixture();
      const old = await prisma.studentGroup.create({
        data: {
          studentId: f.student.id,
          groupId: f.second.id,
          academicPeriodId: f.active.id,
        },
      });
      expect((await f.remove()).status).toBe(200);
      expect(await f.current()).toEqual([]);
      expect(
        await prisma.studentGroup.findUnique({ where: { id: f.history.id } }),
      ).toEqual(f.history);
      expect(
        await prisma.studentGroup.findUnique({ where: { id: old.id } }),
      ).toMatchObject({ status: 'WITHDRAWN', endedAt: expect.any(Date) });
      expect((await f.remove()).status).toBe(200);
    });
    it('serializa dos asignaciones simultáneas y deja una única matrícula actual', async () => {
      const f = await enrollmentFixture();
      const results = await Promise.all([
        f.put(f.first.id),
        f.put(f.second.id),
      ]);
      expect(results.map((x) => x.status)).toEqual([200, 200]);
      expect(await f.current()).toHaveLength(1);
    });
    it('rechaza cambios y retiros de una vista desactualizada', async () => {
      const f = await enrollmentFixture();
      const old = await prisma.studentGroup.create({
        data: {
          studentId: f.student.id,
          groupId: f.first.id,
          academicPeriodId: f.active.id,
        },
      });
      const path = `/academic/students/${f.student.id}/group`;
      const auth = `Bearer ${tenantA.secretariaToken}`;
      const stale = await request(app.getHttpServer())
        .put(path)
        .set('Authorization', auth)
        .send({
          groupId: f.second.id,
          expectedGroupId: null,
          expectedPeriodId: f.active.id,
        });
      expect(stale.status).toBe(409);
      expect(
        (
          await request(app.getHttpServer())
            .put(path)
            .set('Authorization', auth)
            .send({
              groupId: f.second.id,
              expectedGroupId: f.first.id,
              expectedPeriodId: f.past.id,
            })
        ).status,
      ).toBe(409);
      expect(
        (
          await request(app.getHttpServer())
            .delete(path)
            .set('Authorization', auth)
            .query({
              expectedGroupId: f.second.id,
              expectedPeriodId: f.active.id,
            })
        ).status,
      ).toBe(409);
      expect((await f.current()).map((x) => x.id)).toEqual([old.id]);
      expect(
        (
          await request(app.getHttpServer())
            .put(path)
            .set('Authorization', auth)
            .send({
              groupId: f.second.id,
              expectedGroupId: f.first.id,
              expectedPeriodId: f.active.id,
            })
        ).status,
      ).toBe(200);
      expect((await f.current()).map((x) => x.groupId)).toEqual([f.second.id]);
      const logs = await prisma.auditLog.findMany({
        where: {
          tableName: 'StudentGroup',
          institutionId: f.school,
          userId: tenantA.secretaria.id,
        },
      });
      expect(logs).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            recordId: String(old.id),
            action: 'UPDATE',
          }),
          expect.objectContaining({ action: 'CREATE' }),
        ]),
      );
    });
    it('revierte el retiro cuando una escritura posterior falla', async () => {
      const f = await enrollmentFixture();
      const old = await prisma.studentGroup.create({
        data: {
          studentId: f.student.id,
          groupId: f.first.id,
          academicPeriodId: f.active.id,
        },
      });
      // Disposable integration database only; force failure AFTER the old enrollment is withdrawn.
      await prisma.$executeRaw`CREATE FUNCTION rec_test_reject_enrollment() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic enrollment failure'; END; $$`;
      try {
        await prisma.$executeRaw`CREATE TRIGGER rec_test_reject_enrollment BEFORE INSERT ON "StudentGroup" FOR EACH ROW EXECUTE FUNCTION rec_test_reject_enrollment()`;
        expect((await f.put(f.second.id)).status).toBe(500);
        expect((await f.current()).map((x) => x.id)).toEqual([old.id]);
        expect(
          await prisma.studentGroup.findUnique({ where: { id: old.id } }),
        ).toEqual(old);
      } finally {
        await prisma.$executeRaw`DROP TRIGGER IF EXISTS rec_test_reject_enrollment ON "StudentGroup"`;
        await prisma.$executeRaw`DROP FUNCTION IF EXISTS rec_test_reject_enrollment()`;
      }
    });
    it('docentes sólo consultan la lista de un grupo que tienen asignado o dirigen', async () => {
      const f = await enrollmentFixture();
      const roster = () =>
        request(app.getHttpServer())
          .get(`/academic/groups/${f.first.id}/students`)
          .set('Authorization', `Bearer ${tenantA.profesorToken}`);
      expect((await roster()).status).toBe(400);
      await prisma.group.update({
        where: { id: f.first.id },
        data: { directorId: tenantA.profesor.id },
      });
      expect((await roster()).status).toBe(200);
    });
    it('platform no matricula; Secretaría usa solamente el período de su colegio', async () => {
      const otherPeriod = await prisma.academicPeriod.create({
        data: {
          institutionId: tenantB.institution.id,
          nombre: 'Otro período activo',
          codigo: 'otro',
          estado: 'ACTIVE',
          fechaInicio: new Date('2026-01-01'),
          fechaFin: new Date('2026-12-31'),
        },
      });
      const f = await enrollmentFixture();
      const admin = await prisma.user.create({
        data: {
          nombres: 'Administrador',
          apellidos: 'Global',
          email: `global.${f.school}@test.edu`,
          password: HASHED_PASSWORD,
          role: 'SUPER_ADMIN',
        },
      });
      const token = await loginUser(app, admin.email);
      const denied = await request(app.getHttpServer())
        .put(`/academic/students/${f.student.id}/group`)
        .set('Authorization', `Bearer ${token}`)
        .send({ groupId: f.first.id });
      expect(denied.status).toBe(403);
      expect(await f.current()).toHaveLength(0);
      const res = await request(app.getHttpServer())
        .put(`/academic/students/${f.student.id}/group`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ groupId: f.first.id });
      expect(res.status).toBe(200);
      expect(res.body.academicPeriodId).toBe(f.active.id);
      expect(res.body.academicPeriodId).not.toBe(otherPeriod.id);
      expect((await f.current()).map((row) => row.groupId)).toEqual([
        f.first.id,
      ]);
    });
    describe('Promoción preserva historial', () => {
      async function promotionFixture() {
        const f = await enrollmentFixture();
        const grade = await prisma.grade.create({
          data: { institutionId: f.school, nombre: 'Undécimo' },
        });
        const dest = await prisma.group.create({
          data: { institutionId: f.school, gradeId: grade.id, nombre: '11A' },
        });
        const live = await prisma.studentGroup.create({
          data: {
            studentId: f.student.id,
            groupId: f.first.id,
            academicPeriodId: f.active.id,
          },
        });
        const withdrawnStudent = await prisma.user.create({
          data: {
            institutionId: f.school,
            nombres: 'Retirado',
            apellidos: 'Prueba',
            email: `withdrawn.${f.school}@test.edu`,
            password: HASHED_PASSWORD,
            role: 'ESTUDIANTE',
          },
        });
        const withdrawn = await prisma.studentGroup.create({
          data: {
            studentId: withdrawnStudent.id,
            groupId: f.first.id,
            academicPeriodId: f.active.id,
            status: 'WITHDRAWN',
            endedAt: new Date(),
          },
        });
        const formerStudent = await prisma.user.create({
          data: {
            institutionId: f.school,
            nombres: 'Histórico',
            apellidos: 'Prueba',
            email: `former.${f.school}@test.edu`,
            password: HASHED_PASSWORD,
            role: 'ESTUDIANTE',
          },
        });
        const former = await prisma.studentGroup.create({
          data: {
            studentId: formerStudent.id,
            groupId: f.first.id,
            academicPeriodId: f.past.id,
            status: 'ACTIVE',
          },
        });
        const payload = {
          sourceGradeId: f.first.gradeId,
          targetGradeId: grade.id,
          mappings: [
            {
              sourceGroupId: f.first.id,
              targetGroupId: dest.id,
              repeatStudentIds: [] as number[],
            },
          ],
        };
        const post = (preview: boolean, body: unknown = payload) =>
          request(app.getHttpServer())
            .post('/academic/promotions/grade' + (preview ? '/preview' : ''))
            .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
            .send(body);
        return { ...f, grade, dest, live, withdrawn, former, payload, post };
      }
      it('simula y mueve únicamente matrículas actuales, conserva las filas históricas y no reactiva retirados', async () => {
        const f = await promotionFixture();
        const preview = await f.post(true);
        expect(preview.status).toBe(201);
        expect(preview.body.summary[0]).toMatchObject({
          promotedCount: 1,
          promotedStudentIds: [f.student.id],
          beforeCount: 0,
          afterCount: 1,
        });
        const applied = await f.post(false);
        expect(applied.status).toBe(201);
        expect(applied.body.summary[0].promotedCount).toBe(1);
        expect(
          await prisma.studentGroup.findUnique({ where: { id: f.live.id } }),
        ).toMatchObject({ status: 'PROMOTED', endedAt: expect.any(Date) });
        for (const historical of [f.history, f.former, f.withdrawn])
          expect(
            await prisma.studentGroup.findUnique({
              where: { id: historical.id },
            }),
          ).toEqual(historical);
        expect(
          await prisma.studentGroup.findMany({ where: { groupId: f.dest.id } }),
        ).toEqual([
          expect.objectContaining({
            studentId: f.student.id,
            academicPeriodId: f.active.id,
            status: 'ACTIVE',
          }),
        ]);
      });
      it('rechaza destino histórico incompatible sin cerrar la matrícula de origen', async () => {
        const f = await promotionFixture();
        await prisma.studentGroup.create({
          data: {
            studentId: f.student.id,
            groupId: f.dest.id,
            academicPeriodId: f.active.id,
            status: 'CLOSED',
            endedAt: new Date(),
          },
        });
        expect((await f.post(false)).status).toBe(409);
        expect(
          await prisma.studentGroup.findUnique({ where: { id: f.live.id } }),
        ).toEqual(f.live);
      });
      it('rechaza una simulación desactualizada y serializa confirmaciones simultáneas', async () => {
        const f = await promotionFixture();
        const reviewed = {
          ...f.payload,
          expectedPeriodId: f.active.id,
          mappings: [
            { ...f.payload.mappings[0], expectedStudentIds: [f.student.id] },
          ],
        };
        expect((await f.post(true, reviewed)).status).toBe(201);
        // New enrollment after simulation; the reviewed roster is no longer valid.
        const newcomer = await prisma.user.create({
          data: {
            institutionId: f.school,
            nombres: 'Nuevo',
            apellidos: 'Prueba',
            email: `newcomer.${f.school}@test.edu`,
            password: HASHED_PASSWORD,
            role: 'ESTUDIANTE',
          },
        });
        const enrollment = await prisma.studentGroup.create({
          data: {
            studentId: newcomer.id,
            groupId: f.first.id,
            academicPeriodId: f.active.id,
          },
        });
        expect((await f.post(false, reviewed)).status).toBe(409);
        expect(
          await prisma.studentGroup.findUnique({ where: { id: f.live.id } }),
        ).toEqual(f.live);
        expect(
          await prisma.studentGroup.findUnique({
            where: { id: enrollment.id },
          }),
        ).toEqual(enrollment);
        const refreshed = {
          ...reviewed,
          mappings: [
            {
              ...reviewed.mappings[0],
              expectedStudentIds: [f.student.id, newcomer.id],
            },
          ],
        };
        const results = await Promise.all([
          f.post(false, refreshed),
          f.post(false, refreshed),
        ]);
        expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
        expect(
          await prisma.studentGroup.count({
            where: {
              groupId: f.dest.id,
              academicPeriodId: f.active.id,
              status: 'ACTIVE',
            },
          }),
        ).toBe(2);
      });
      it('rechaza mapeos duplicados y repetidores que no pertenecen al grupo', async () => {
        const f = await promotionFixture();
        expect(
          (
            await f.post(true, {
              ...f.payload,
              mappings: [...f.payload.mappings, ...f.payload.mappings],
            })
          ).status,
        ).toBe(400);
        expect(
          (
            await f.post(false, {
              ...f.payload,
              mappings: [
                {
                  ...f.payload.mappings[0],
                  repeatStudentIds: [f.withdrawn.studentId],
                },
              ],
            })
          ).status,
        ).toBe(400);
        expect(
          await prisma.studentGroup.findUnique({ where: { id: f.live.id } }),
        ).toEqual(f.live);
      });
    });
    it('directorio paginado cuenta toda la escuela, distingue historial y permite buscar fuera de la primera página', async () => {
      const f = await enrollmentFixture();
      await prisma.studentGroup.create({
        data: {
          studentId: f.student.id,
          groupId: f.first.id,
          academicPeriodId: f.active.id,
        },
      });
      await prisma.user.createMany({
        data: Array.from({ length: 25 }, (_, i) => ({
          institutionId: f.school,
          nombres: 'Estudiante',
          apellidos: String(i),
          email: `directorio.${f.school}.${i}@test.edu`,
          codigo: `directorio-codigo-${f.school}-${i}`,
          password: HASHED_PASSWORD,
          role: 'ESTUDIANTE' as const,
        })),
      });
      await prisma.user.create({
        data: {
          institutionId: tenantB.institution.id,
          nombres: 'Zaira',
          apellidos: 'Otra institución',
          email: `otra.${f.school}@test.edu`,
          password: HASHED_PASSWORD,
          role: 'ESTUDIANTE',
        },
      });
      const list = (query: Record<string, unknown>) =>
        request(app.getHttpServer())
          .get('/academic/students/directory')
          .query(query)
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      const all = await list({ page: 1, limit: 20 });
      expect(all.status).toBe(200);
      expect(all.body.meta.total).toBe(26);
      expect(all.body.data).toHaveLength(20);
      expect(all.body.census).toEqual({
        total: 26,
        withGroup: 1,
        withoutGroup: 25,
      });
      const found = await list({ q: 'Zaira Histórica' });
      expect(found.status).toBe(200);
      expect(found.body.data).toEqual([
        expect.objectContaining({
          id: f.student.id,
          currentGroup: expect.objectContaining({ id: f.first.id }),
        }),
      ]);
      expect((await list({ q: '10A' })).body.data).toEqual([
        expect.objectContaining({ id: f.student.id }),
      ]);
      expect(
        (await list({ q: `directorio-codigo-${f.school}-24` })).body.meta.total,
      ).toBe(1);
      expect((await list({ groupId: f.other.id })).body.meta.total).toBe(0);
      expect((await list({ limit: 101 })).status).toBe(400);
      expect(
        (
          await request(app.getHttpServer())
            .get('/academic/students/directory')
            .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        ).status,
      ).toBe(403);
    });
  });

  describe('Catálogos actualizados y paginación por institución', () => {
    const auth = (token: string) => `Bearer ${token}`;

    it('refleja grupos nuevos en un listado de grados previamente consultado', async () => {
      const grade = await prisma.grade.create({
        data: { institutionId: tenantA.institution.id, nombre: 'Primero' },
      });
      const list = () =>
        request(app.getHttpServer())
          .get('/academic/grades')
          .set('Authorization', auth(tenantA.secretariaToken));
      const before = await list();
      expect(before.status).toBe(200);
      expect(before.body.data[0].groups).toEqual([]);

      const created = await request(app.getHttpServer())
        .post('/academic/groups')
        .set('Authorization', auth(tenantA.secretariaToken))
        .send({ nombre: '1A', gradeId: grade.id });
      expect(created.status).toBe(201);
      const after = await list();
      expect(after.status).toBe(200);
      expect(after.body.data[0].groups).toEqual([
        expect.objectContaining({ id: created.body.id, nombre: '1A' }),
      ]);
      const other = await request(app.getHttpServer())
        .get('/academic/grades')
        .set('Authorization', auth(tenantB.secretariaToken));
      expect(other.body.data).toEqual([]);
    });

    it('actualiza grados relacionados en el listado de grupos sin depender de caché local', async () => {
      const grade = await prisma.grade.create({
        data: { institutionId: tenantA.institution.id, nombre: 'Segundo' },
      });
      await prisma.group.create({
        data: {
          institutionId: tenantA.institution.id,
          gradeId: grade.id,
          nombre: '2A',
        },
      });
      const list = () =>
        request(app.getHttpServer())
          .get('/academic/groups')
          .set('Authorization', auth(tenantA.profesorToken));
      const before = await list();
      expect(before.status).toBe(200);
      expect(before.body.data[0].grade.nombre).toBe('Segundo');

      const rename = await request(app.getHttpServer())
        .put(`/academic/grades/${grade.id}`)
        .set('Authorization', auth(tenantA.secretariaToken))
        .send({ nombre: 'Segundo actualizado' });
      expect(rename.status).toBe(200);
      const after = await list();
      expect(after.status).toBe(200);
      expect(after.body.data[0].grade.nombre).toBe('Segundo actualizado');
    });

    it('mantiene orden, conteo y aislamiento después de crear y retirar materias', async () => {
      const first = await prisma.subject.create({
        data: { institutionId: tenantA.institution.id, nombre: 'Matemáticas' },
      });
      await prisma.subject.create({
        data: { institutionId: tenantB.institution.id, nombre: 'Privada B' },
      });
      const list = (page: number) =>
        request(app.getHttpServer())
          .get('/academic/subjects')
          .query({ page, limit: 1 })
          .set('Authorization', auth(tenantA.secretariaToken));
      const before = await list(1);
      expect(before.status).toBe(200);
      expect(before.body.meta.total).toBe(1);

      const created = await request(app.getHttpServer())
        .post('/academic/subjects')
        .set('Authorization', auth(tenantA.secretariaToken))
        .send({ nombre: 'Ciencias' });
      expect(created.status).toBe(201);
      const page1 = await list(1);
      const page2 = await list(2);
      expect(page1.body.meta).toEqual({
        total: 2,
        page: 1,
        limit: 1,
        totalPages: 2,
      });
      expect(page1.body.data.map((row: { id: number }) => row.id)).toEqual([
        first.id,
      ]);
      expect(page2.body.data.map((row: { id: number }) => row.id)).toEqual([
        created.body.id,
      ]);

      const deleted = await request(app.getHttpServer())
        .delete(`/academic/subjects/${first.id}`)
        .set('Authorization', auth(tenantA.secretariaToken));
      expect(deleted.status).toBe(200);
      const final = await list(1);
      expect(final.body.meta.total).toBe(1);
      expect(final.body.data.map((row: { id: number }) => row.id)).toEqual([
        created.body.id,
      ]);
      expect((await list(2)).body.data).toEqual([]);
    });
  });

  // ─── Grades ──────────────────────────────────────────────────────────────

  describe('Grades (grados)', () => {
    it('SECRETARIA puede crear un grado → 201', async () => {
      const res = await request(app.getHttpServer())
        .post('/academic/grades')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ nombre: 'Primero' });

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('id');
      expect(res.body.nombre).toBe('Primero');
      expect(res.body.institutionId).toBe(tenantA.institution.id);
    });

    it('SECRETARIA de otra institución no puede crear grado en institución ajena (aislamiento por tenant) → crea en su propia institución', async () => {
      // El guard TenantBoundary bloquea si se pasa institutionId cruzado,
      // pero createGrade usa el institutionId del JWT, no del body.
      // Verificamos que el grado queda en la institución del actor.
      const res = await request(app.getHttpServer())
        .post('/academic/grades')
        .set('Authorization', `Bearer ${tenantB.secretariaToken}`)
        .send({ nombre: 'Grado de B' });

      expect(res.status).toBe(201);
      expect(res.body.institutionId).toBe(tenantB.institution.id);
      // Nunca en institución A
      expect(res.body.institutionId).not.toBe(tenantA.institution.id);
    });

    it('Campos inválidos (body vacío) → error (400 o 500)', async () => {
      const res = await request(app.getHttpServer())
        .post('/academic/grades')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({});

      expect(res.status).toBeGreaterThanOrEqual(400);
    });

    it('Listar grados de la institución → 200', async () => {
      await request(app.getHttpServer())
        .post('/academic/grades')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ nombre: 'Primero' });

      await request(app.getHttpServer())
        .post('/academic/grades')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ nombre: 'Segundo' });

      const res = await request(app.getHttpServer())
        .get('/academic/grades')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('data');
      expect(res.body.data.length).toBe(2);
    });

    it('PROFESOR no puede crear grados → 403', async () => {
      const res = await request(app.getHttpServer())
        .post('/academic/grades')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        .send({ nombre: 'Grado prohibido' });

      expect(res.status).toBe(403);
    });
  });

  // ─── Groups ──────────────────────────────────────────────────────────────

  describe('Groups (grupos)', () => {
    it('SECRETARIA puede crear un grupo → 201', async () => {
      const gradeRes = await request(app.getHttpServer())
        .post('/academic/grades')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ nombre: 'Primero' });

      const res = await request(app.getHttpServer())
        .post('/academic/groups')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ nombre: 'Grupo A', gradeId: gradeRes.body.id });

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('id');
      expect(res.body.nombre).toBe('Grupo A');
      expect(res.body.gradeId).toBe(gradeRes.body.id);
      expect(res.body.institutionId).toBe(tenantA.institution.id);
    });

    it('Listar grupos → 200', async () => {
      const gradeRes = await request(app.getHttpServer())
        .post('/academic/grades')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ nombre: 'Primero' });

      await request(app.getHttpServer())
        .post('/academic/groups')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ nombre: 'Grupo A', gradeId: gradeRes.body.id });

      const res = await request(app.getHttpServer())
        .get('/academic/groups')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('data');
      expect(res.body.data.length).toBe(1);
      expect(res.body.data[0].nombre).toBe('Grupo A');
    });

    it('PROFESOR no puede crear grupos → 403', async () => {
      const res = await request(app.getHttpServer())
        .post('/academic/groups')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        .send({ nombre: 'Grupo prohibido', gradeId: 1 });

      expect(res.status).toBe(403);
    });

    it('Crear grupo con gradeId inexistente → 400', async () => {
      const res = await request(app.getHttpServer())
        .post('/academic/groups')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ nombre: 'Grupo fantasma', gradeId: 99999 });

      expect(res.status).toBe(400);
    });

    it('Crear grupo con gradeId de otra institución → 400', async () => {
      // Crear grado en institución B
      const gradeB = await request(app.getHttpServer())
        .post('/academic/grades')
        .set('Authorization', `Bearer ${tenantB.secretariaToken}`)
        .send({ nombre: 'Grado B' });

      // Secretaria A intenta crear grupo con grado de B
      const res = await request(app.getHttpServer())
        .post('/academic/groups')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ nombre: 'Grupo cruzado', gradeId: gradeB.body.id });

      expect(res.status).toBe(400);
    });
  });

  // ─── Subjects ────────────────────────────────────────────────────────────

  describe('Subjects (materias)', () => {
    it('SECRETARIA puede crear una materia → 201', async () => {
      const res = await request(app.getHttpServer())
        .post('/academic/subjects')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ nombre: 'Matemáticas', codigo: 'MAT-01' });

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('id');
      expect(res.body.nombre).toBe('Matemáticas');
      expect(res.body.codigo).toBe('MAT-01');
      expect(res.body.institutionId).toBe(tenantA.institution.id);
    });

    it('Listar materias → 200', async () => {
      await request(app.getHttpServer())
        .post('/academic/subjects')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ nombre: 'Matemáticas' });

      await request(app.getHttpServer())
        .post('/academic/subjects')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ nombre: 'Español' });

      const res = await request(app.getHttpServer())
        .get('/academic/subjects')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('data');
      expect(res.body.data.length).toBe(2);
    });

    it('PROFESOR no puede crear materias → 403', async () => {
      const res = await request(app.getHttpServer())
        .post('/academic/subjects')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        .send({ nombre: 'Materia prohibida' });

      expect(res.status).toBe(403);
    });
  });

  // ─── Academic Periods ────────────────────────────────────────────────────

  describe('AcademicPeriods (periodos)', () => {
    const periodDto = (codigo: string) => ({
      nombre: codigo,
      codigo,
      fechaInicio: '2026-01-01',
      fechaFin: '2026-12-31',
    });

    async function platformToken() {
      const admin = await prisma.user.create({
        data: {
          nombres: 'Admin',
          apellidos: 'Plataforma',
          email: 'platform-periods@test.edu',
          password: HASHED_PASSWORD,
          role: 'SUPER_ADMIN',
        },
      });
      return loginUser(app, admin.email);
    }

    async function fixturePeriod(
      institutionId: number,
      codigo: string,
      active = false,
    ) {
      return prisma.academicPeriod.create({
        data: {
          ...periodDto(codigo),
          institutionId,
          fechaInicio: new Date('2026-01-01'),
          fechaFin: new Date('2026-12-31'),
          estado: active ? 'ACTIVE' : 'DRAFT',
        },
      });
    }

    async function rolloverFixture() {
      const school = tenantA.institution.id;
      const old = await fixturePeriod(school, 'OLD', true);
      const next = await fixturePeriod(school, 'NEXT');
      const other = await fixturePeriod(tenantB.institution.id, 'OTHER', true);
      const grade = await prisma.grade.create({
        data: { institutionId: school, nombre: 'Décimo' },
      });
      const group = await prisma.group.create({
        data: { institutionId: school, gradeId: grade.id, nombre: '10A' },
      });
      const subject = await prisma.subject.create({
        data: { institutionId: school, nombre: 'Matemáticas' },
      });
      const link = await prisma.groupSubject.create({
        data: {
          groupId: group.id,
          subjectId: subject.id,
          academicPeriodId: old.id,
          weeklyHours: 4,
        },
      });
      const offering = await prisma.academicOffering.create({
        data: {
          groupId: group.id,
          subjectId: subject.id,
          groupSubjectId: link.id,
          academicPeriodId: old.id,
          weeklyHours: 4,
        },
      });
      const assignment = await prisma.teacherAssignment.create({
        data: {
          groupId: group.id,
          subjectId: subject.id,
          teacherId: tenantA.profesor.id,
          academicOfferingId: offering.id,
        },
      });
      const mirror = await prisma.teacherOfferingAssignment.create({
        data: {
          teacherId: assignment.teacherId,
          academicOfferingId: offering.id,
        },
      });
      const student = await prisma.user.create({
        data: {
          institutionId: school,
          nombres: 'Alumno',
          apellidos: 'Sintético',
          email: 'rollover-student@test.edu',
          password: HASHED_PASSWORD,
          role: 'ESTUDIANTE',
        },
      });
      const enrollment = await prisma.studentGroup.create({
        data: {
          studentId: student.id,
          groupId: group.id,
          academicPeriodId: old.id,
        },
      });
      const record = await prisma.studentAcademicRecord.create({
        data: {
          studentId: student.id,
          groupId: group.id,
          subjectId: subject.id,
          academicOfferingId: offering.id,
          notaFinal: 4,
        },
      });
      const evaluation = await prisma.academicEvaluation.create({
        data: {
          academicOfferingId: offering.id,
          titulo: 'Parcial previo',
          orden: 0,
        },
      });
      const note = await prisma.evaluationGrade.create({
        data: {
          academicEvaluationId: evaluation.id,
          studentGroupId: enrollment.id,
          nota: 4,
        },
      });
      return {
        school,
        old,
        next,
        other,
        group,
        subject,
        link,
        offering,
        assignment,
        mirror,
        enrollment,
        record,
        evaluation,
        note,
      };
    }

    it('P0 rollover: materializa currículo y docentes, no copia matrícula ni notas', async () => {
      const f = await rolloverFixture();
      const outsider = await prisma.teacherAssignment.create({
        data: {
          groupId: f.group.id,
          subjectId: f.subject.id,
          teacherId: tenantB.profesor.id,
          academicOfferingId: f.offering.id,
        },
      });
      await prisma.teacherOfferingAssignment.create({
        data: {
          teacherId: tenantB.profesor.id,
          academicOfferingId: f.offering.id,
        },
      });
      const retired = await prisma.subject.create({
        data: { institutionId: f.school, nombre: 'Retirada' },
      });
      await prisma.groupSubject.create({
        data: { groupId: f.group.id, subjectId: retired.id, isActive: false },
      });
      const archived = await prisma.subject.create({
        data: {
          institutionId: f.school,
          nombre: 'Archivada',
          deletedAt: new Date(),
        },
      });
      await prisma.groupSubject.create({
        data: { groupId: f.group.id, subjectId: archived.id },
      });
      const latest = await prisma.auditLog.findFirst({
        orderBy: { id: 'desc' },
        select: { id: true },
      });
      const newAudit = { gt: latest?.id ?? 0 };
      const actor = tenantA.secretariaToken;
      const activate = () =>
        request(app.getHttpServer())
          .put(`/academic/periods/${f.next.id}/activate`)
          .set('Authorization', `Bearer ${actor}`);
      expect((await activate()).status).toBe(200);
      const offers = await prisma.academicOffering.findMany({
        where: { academicPeriodId: f.next.id },
      });
      expect(offers).toHaveLength(1);
      expect(offers[0]).toMatchObject({
        groupId: f.group.id,
        subjectId: f.subject.id,
        groupSubjectId: f.link.id,
        weeklyHours: 4,
        isActive: true,
      });
      const current = offers[0];
      expect(
        await prisma.teacherAssignment.findUnique({
          where: { id: f.assignment.id },
        }),
      ).toMatchObject({ academicOfferingId: current.id });
      expect(
        await prisma.teacherAssignment.findUnique({
          where: { id: outsider.id },
        }),
      ).toEqual(outsider);
      expect(
        await prisma.teacherOfferingAssignment.findMany({
          where: { academicOfferingId: current.id },
        }),
      ).toMatchObject([{ teacherId: tenantA.profesor.id }]);
      expect(
        await prisma.groupSubject.findUnique({ where: { id: f.link.id } }),
      ).toMatchObject({ academicPeriodId: f.next.id });
      expect(
        await prisma.academicOffering.findUnique({
          where: { id: f.offering.id },
        }),
      ).toEqual(f.offering);
      expect(
        await prisma.teacherOfferingAssignment.findUnique({
          where: { id: f.mirror.id },
        }),
      ).toEqual(f.mirror);
      expect(
        await prisma.studentAcademicRecord.findUnique({
          where: { id: f.record.id },
        }),
      ).toEqual(f.record);
      expect(
        await prisma.evaluationGrade.findUnique({ where: { id: f.note.id } }),
      ).toEqual(f.note);
      expect(
        await prisma.studentGroup.count({
          where: { academicPeriodId: f.next.id },
        }),
      ).toBe(0);
      expect(
        await prisma.studentAcademicRecord.count({
          where: { academicOfferingId: current.id },
        }),
      ).toBe(0);
      expect(
        await prisma.academicEvaluation.count({
          where: { academicOfferingId: current.id },
        }),
      ).toBe(0);
      expect(
        await prisma.academicPeriod.findUnique({ where: { id: f.other.id } }),
      ).toEqual(f.other);
      const detail = await request(app.getHttpServer())
        .get(`/academic/offerings/${f.offering.id}`)
        .set('Authorization', `Bearer ${actor}`);
      expect(detail.status).toBe(200);
      expect(detail.body.teacherAssignments).toEqual([]);
      expect(
        detail.body.teacherOfferingAssignments.map(
          (row: { teacherId: number }) => row.teacherId,
        ),
      ).toEqual([tenantA.profesor.id]);
      const activePeriodAudits = await prisma.auditLog.findMany({
        where: {
          institutionId: f.school,
          tableName: 'AcademicPeriod',
          id: newAudit,
          recordId: String(f.next.id),
          userId: tenantA.secretaria.id,
        },
        orderBy: { id: 'desc' },
        take: 1,
      });
      expect(activePeriodAudits[0]).toMatchObject({
        action: 'UPDATE',
        newValues: { estado: 'ACTIVE' },
      });
      const audits = await prisma.auditLog.count({
        where: {
          institutionId: f.school,
          tableName: 'AcademicOffering',
          id: newAudit,
          recordId: String(current.id),
          action: 'CREATE',
          userId: tenantA.secretaria.id,
        },
      });
      expect(audits).toBe(1);
      expect((await activate()).status).toBe(200);
      expect(
        await prisma.academicOffering.findMany({
          where: { academicPeriodId: f.next.id },
        }),
      ).toEqual(offers);
      expect(
        await prisma.teacherOfferingAssignment.count({
          where: { academicOfferingId: current.id },
        }),
      ).toBe(1);
      expect(
        await prisma.auditLog.count({
          where: {
            institutionId: f.school,
            tableName: 'AcademicOffering',
            id: newAudit,
            recordId: String(current.id),
            action: 'CREATE',
            userId: tenantA.secretaria.id,
          },
        }),
      ).toBe(audits);
    });

    it('P0 rollover: plataforma crea activo con las relaciones operativas del colegio', async () => {
      const f = await rolloverFixture();
      const token = await platformToken();
      const response = await request(app.getHttpServer())
        .post(`/institutions/${tenantA.institution.publicId}/periods`)
        .set('Authorization', `Bearer ${token}`)
        .send(periodDto('NEW'));
      expect(response.status).toBe(201);
      const offer = await prisma.academicOffering.findFirst({
        where: {
          academicPeriodId: response.body.id,
          groupId: f.group.id,
          subjectId: f.subject.id,
        },
      });
      expect(offer).not.toBeNull();
      expect(
        await prisma.teacherOfferingAssignment.count({
          where: {
            academicOfferingId: offer!.id,
            teacherId: tenantA.profesor.id,
          },
        }),
      ).toBe(1);
      expect(
        await prisma.academicPeriod.findUnique({ where: { id: f.other.id } }),
      ).toEqual(f.other);
    });

    it('P0 rollover: fallo de espejo hace rollback del cierre, vínculos y ofertas', async () => {
      const f = await rolloverFixture();
      await prisma.$executeRawUnsafe(
        `CREATE FUNCTION fail_rollover_mirror() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."academicOfferingId" <> ${f.offering.id} THEN RAISE EXCEPTION 'synthetic rollover failure'; END IF; RETURN NEW; END $$`,
      );
      try {
        await prisma.$executeRawUnsafe(
          'CREATE TRIGGER fail_rollover_mirror BEFORE INSERT ON "TeacherOfferingAssignment" FOR EACH ROW EXECUTE FUNCTION fail_rollover_mirror()',
        );
        const res = await request(app.getHttpServer())
          .put(`/academic/periods/${f.next.id}/activate`)
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
        expect(res.status).toBeGreaterThanOrEqual(400);
        expect(
          await prisma.academicPeriod.findUnique({ where: { id: f.old.id } }),
        ).toEqual(f.old);
        expect(
          await prisma.academicPeriod.findUnique({ where: { id: f.next.id } }),
        ).toEqual(f.next);
        expect(
          await prisma.groupSubject.findUnique({ where: { id: f.link.id } }),
        ).toEqual(f.link);
        expect(
          await prisma.teacherAssignment.findUnique({
            where: { id: f.assignment.id },
          }),
        ).toEqual(f.assignment);
        expect(
          await prisma.academicOffering.count({
            where: { academicPeriodId: f.next.id },
          }),
        ).toBe(0);
      } finally {
        await prisma.$executeRawUnsafe(
          'DROP TRIGGER IF EXISTS fail_rollover_mirror ON "TeacherOfferingAssignment"',
        );
        await prisma.$executeRawUnsafe(
          'DROP FUNCTION IF EXISTS fail_rollover_mirror()',
        );
      }
    });

    it('P0 rollover: oferta retirada no se reactiva al volver a abrir un período', async () => {
      const f = await rolloverFixture();
      const disabled = await prisma.academicOffering.create({
        data: {
          groupId: f.group.id,
          subjectId: f.subject.id,
          groupSubjectId: f.link.id,
          academicPeriodId: f.next.id,
          isActive: false,
        },
      });
      await prisma.teacherOfferingAssignment.create({
        data: {
          academicOfferingId: disabled.id,
          teacherId: tenantA.profesor.id,
        },
      });
      const res = await request(app.getHttpServer())
        .put(`/academic/periods/${f.next.id}/activate`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      expect(res.status).toBe(200);
      expect(
        await prisma.academicOffering.findUnique({
          where: { id: disabled.id },
        }),
      ).toEqual(disabled);
      expect(
        await prisma.teacherAssignment.findUnique({
          where: { id: f.assignment.id },
        }),
      ).toMatchObject({ academicOfferingId: null });
      expect(
        await prisma.teacherOfferingAssignment.count({
          where: { academicOfferingId: disabled.id },
        }),
      ).toBe(0);
      expect(
        await prisma.teacherOfferingAssignment.findUnique({
          where: { id: f.mirror.id },
        }),
      ).toEqual(f.mirror);
    });

    it('P0 rollover: currículo incoherente entre colegios impide activar sin cambios parciales', async () => {
      const f = await rolloverFixture();
      const foreign = await prisma.subject.create({
        data: { institutionId: tenantB.institution.id, nombre: 'Ajena' },
      });
      const invalid = await prisma.groupSubject.create({
        data: { groupId: f.group.id, subjectId: foreign.id },
      });
      const res = await request(app.getHttpServer())
        .put(`/academic/periods/${f.next.id}/activate`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      expect(res.status).toBe(409);
      expect(
        await prisma.academicPeriod.findUnique({ where: { id: f.old.id } }),
      ).toEqual(f.old);
      expect(
        await prisma.academicPeriod.findUnique({ where: { id: f.next.id } }),
      ).toEqual(f.next);
      expect(
        await prisma.academicOffering.count({
          where: { academicPeriodId: f.next.id },
        }),
      ).toBe(0);
      expect(
        await prisma.groupSubject.findUnique({ where: { id: invalid.id } }),
      ).toEqual(invalid);
    });

    it('P0 rollover: reabrir período no devuelve permiso a docente retirado y conserva calificación', async () => {
      const f = await rolloverFixture();
      const activate = (id: number) =>
        request(app.getHttpServer())
          .put(`/academic/periods/${id}/activate`)
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      expect((await activate(f.next.id)).status).toBe(200);
      const res = await request(app.getHttpServer())
        .delete(`/academic/teachers/assignments/${f.assignment.id}`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      expect(res.status).toBe(200);
      expect(
        await prisma.teacherOfferingAssignment.findUnique({
          where: { id: f.mirror.id },
        }),
      ).toEqual(f.mirror);
      expect((await activate(f.old.id)).status).toBe(200);
      expect(
        await prisma.teacherOfferingAssignment.findUnique({
          where: { id: f.mirror.id },
        }),
      ).toBeNull();
      expect(
        await prisma.studentAcademicRecord.findUnique({
          where: { id: f.record.id },
        }),
      ).toEqual(f.record);
      expect(
        await prisma.evaluationGrade.findUnique({ where: { id: f.note.id } }),
      ).toEqual(f.note);
      expect(
        await prisma.academicPeriod.findUnique({ where: { id: f.old.id } }),
      ).toMatchObject({ estado: 'ACTIVE', fechaCierre: null });
      expect(
        await prisma.academicPeriod.findUnique({ where: { id: f.next.id } }),
      ).toMatchObject({ estado: 'CLOSED', fechaCierre: expect.any(Date) });
    });

    it('P0 rollover: protege períodos usados de borrado por cascada y conserva borrador vacío eliminable', async () => {
      const f = await rolloverFixture();
      const token = await platformToken();
      const remove = (id: number) =>
        request(app.getHttpServer())
          .delete(`/institutions/${tenantA.institution.publicId}/periods/${id}`)
          .set('Authorization', `Bearer ${token}`);
      expect((await remove(f.old.id)).status).toBe(409);
      const linkedDraft = await fixturePeriod(f.school, 'LINKED');
      await prisma.academicOffering.create({
        data: {
          groupId: f.group.id,
          subjectId: f.subject.id,
          academicPeriodId: linkedDraft.id,
          groupSubjectId: f.link.id,
        },
      });
      expect((await remove(linkedDraft.id)).status).toBe(409);
      expect((await remove(f.other.id)).status).toBe(404);
      expect((await remove(f.next.id)).status).toBe(200);
      expect(
        await prisma.academicPeriod.findUnique({ where: { id: f.next.id } }),
      ).toBeNull();
      expect(
        await prisma.studentAcademicRecord.findUnique({
          where: { id: f.record.id },
        }),
      ).toEqual(f.record);
      expect(
        await prisma.evaluationGrade.findUnique({ where: { id: f.note.id } }),
      ).toEqual(f.note);
    });

    it.each([20, 100])(
      'P0 rollover: configura por lote %i grupos sin período activo previo',
      async (groupsCount) => {
        const school = tenantA.institution.id;
        if (groupsCount === 100) {
          // Common fresh-cohort case: planner stats still describe tiny
          // catalog tables just before the large batch is imported.
          // The rollover must finish without a timeout or manual ANALYZE.
          await prisma.$executeRaw`ANALYZE "Group", "GroupSubject", "Grade", "Subject", "AcademicOffering", "TeacherAssignment", "TeacherOfferingAssignment", "User"`;
        }
        const grade = await prisma.grade.create({
          data: { institutionId: school, nombre: 'Escala sintética' },
        });
        const groups = await prisma.group.createManyAndReturn({
          data: Array.from({ length: groupsCount }, (_, i) => ({
            institutionId: school,
            gradeId: grade.id,
            nombre: `G${i}`,
          })),
        });
        const subjects = await prisma.subject.createManyAndReturn({
          data: Array.from({ length: 10 }, (_, i) => ({
            institutionId: school,
            nombre: `M${i}`,
          })),
        });
        const pairs = groups.flatMap((g) =>
          subjects.map((s) => ({ groupId: g.id, subjectId: s.id })),
        );
        await prisma.groupSubject.createMany({ data: pairs });
        const teachers = await prisma.user.createManyAndReturn({
          data: Array.from({ length: 20 }, (_, i) => ({
            institutionId: school,
            nombres: 'Docente',
            apellidos: `Carga ${i}`,
            email: `rollover-scale-${i}@test.edu`,
            password: HASHED_PASSWORD,
            role: 'PROFESOR' as const,
          })),
        });
        await prisma.teacherAssignment.createMany({
          data: pairs.map((pair, index) => ({
            ...pair,
            teacherId: teachers[index % teachers.length].id,
          })),
        });
        const next = await fixturePeriod(school, 'FIRST');
        const activate = () =>
          request(app.getHttpServer())
            .put(`/academic/periods/${next.id}/activate`)
            .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
        const begin = Date.now();
        expect((await activate()).status).toBe(200);
        const firstMs = Date.now() - begin;
        const repeat = Date.now();
        expect((await activate()).status).toBe(200);
        const repeatMs = Date.now() - repeat;
        console.log(
          `rollover synthetic ${pairs.length} offers: activation ${firstMs}ms, idempotent ${repeatMs}ms`,
        );
        expect(
          await prisma.academicOffering.count({
            where: { academicPeriodId: next.id },
          }),
        ).toBe(pairs.length);
        expect(
          await prisma.teacherOfferingAssignment.count({
            where: { academicOffering: { academicPeriodId: next.id } },
          }),
        ).toBe(pairs.length);
        expect(
          await prisma.teacherAssignment.count({
            where: { academicOffering: { academicPeriodId: next.id } },
          }),
        ).toBe(pairs.length);
        expect(
          await prisma.studentGroup.count({
            where: { academicPeriodId: next.id },
          }),
        ).toBe(0);
      },
    );

    it('P0 rollover: activaciones simultáneas materializan cada período y solo el activo recibe punteros operativos', async () => {
      const f = await rolloverFixture();
      const otherNext = await fixturePeriod(f.school, 'NEXT2');
      const activate = (id: number) =>
        request(app.getHttpServer())
          .put(`/academic/periods/${id}/activate`)
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`);
      const results = await Promise.all([
        activate(f.next.id),
        activate(otherNext.id),
      ]);
      expect(results.map((x) => x.status)).toEqual([200, 200]);
      const periods = await prisma.academicPeriod.findMany({
        where: { institutionId: f.school, estado: 'ACTIVE' },
      });
      expect(periods).toHaveLength(1);
      const offers = await prisma.academicOffering.findMany({
        where: { academicPeriodId: { in: [f.next.id, otherNext.id] } },
      });
      expect(offers).toHaveLength(2);
      const operational = offers.find(
        (o) => o.academicPeriodId === periods[0].id,
      );
      expect(operational).toBeTruthy();
      expect(
        await prisma.groupSubject.findUnique({ where: { id: f.link.id } }),
      ).toMatchObject({ academicPeriodId: periods[0].id });
      expect(
        await prisma.teacherAssignment.findUnique({
          where: { id: f.assignment.id },
        }),
      ).toMatchObject({ academicOfferingId: operational!.id });
      expect(
        await prisma.teacherOfferingAssignment.count({
          where: {
            academicOfferingId: { in: offers.map((o) => o.id) },
            teacherId: tenantA.profesor.id,
          },
        }),
      ).toBe(2);
      expect(
        await prisma.evaluationGrade.findUnique({ where: { id: f.note.id } }),
      ).toEqual(f.note);
    });

    it('P0 rollover: carrera eliminar borrador vs activar no borra período confirmado', async () => {
      const f = await rolloverFixture();
      const token = await platformToken();
      const [activated, removed] = await Promise.all([
        request(app.getHttpServer())
          .put(`/academic/periods/${f.next.id}/activate`)
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`),
        request(app.getHttpServer())
          .delete(
            `/institutions/${tenantA.institution.publicId}/periods/${f.next.id}`,
          )
          .set('Authorization', `Bearer ${token}`),
      ]);
      if (activated.status === 200) {
        expect(removed.status).toBe(409);
        expect(
          await prisma.academicPeriod.findUnique({ where: { id: f.next.id } }),
        ).toMatchObject({ estado: 'ACTIVE' });
        expect(
          await prisma.academicOffering.count({
            where: { academicPeriodId: f.next.id },
          }),
        ).toBe(1);
      } else {
        expect([activated.status, removed.status]).toEqual([404, 200]);
        expect(
          await prisma.academicPeriod.findUnique({ where: { id: f.next.id } }),
        ).toBeNull();
        expect(
          await prisma.academicPeriod.findUnique({ where: { id: f.old.id } }),
        ).toEqual(f.old);
      }
      expect(
        await prisma.studentAcademicRecord.findUnique({
          where: { id: f.record.id },
        }),
      ).toEqual(f.record);
    });

    it('P0: SUPER_ADMIN activa solo el colegio propietario del período', async () => {
      const token = await platformToken();
      const oldA = await fixturePeriod(tenantA.institution.id, 'A1', true);
      const nextA = await fixturePeriod(tenantA.institution.id, 'A2');
      const oldB = await fixturePeriod(tenantB.institution.id, 'B1', true);
      const response = await request(app.getHttpServer())
        .put(`/academic/periods/${nextA.id}/activate`)
        .set('Authorization', `Bearer ${token}`);
      expect(response.status).toBe(200);
      expect(response.body.estado).toBe('ACTIVE');
      expect(
        (
          await prisma.academicPeriod.findUniqueOrThrow({
            where: { id: oldA.id },
          })
        ).estado,
      ).toBe('CLOSED');
      expect(
        (
          await prisma.academicPeriod.findUniqueOrThrow({
            where: { id: oldB.id },
          })
        ).estado,
      ).toBe('ACTIVE');
    });

    it('P0: crear período activo desde plataforma no deja dos activos ni afecta otro colegio', async () => {
      const token = await platformToken();
      const oldA = await fixturePeriod(tenantA.institution.id, 'A1', true);
      const oldB = await fixturePeriod(tenantB.institution.id, 'B1', true);
      const response = await request(app.getHttpServer())
        .post(`/institutions/${tenantA.institution.publicId}/periods`)
        .set('Authorization', `Bearer ${token}`)
        .send(periodDto('A2'));
      expect(response.status).toBe(201);
      expect(response.body.estado).toBe('ACTIVE');
      expect(
        (
          await prisma.academicPeriod.findUniqueOrThrow({
            where: { id: oldA.id },
          })
        ).estado,
      ).toBe('CLOSED');
      expect(
        (
          await prisma.academicPeriod.findUniqueOrThrow({
            where: { id: oldB.id },
          })
        ).estado,
      ).toBe('ACTIVE');
      const duplicate = await request(app.getHttpServer())
        .post(`/institutions/${tenantA.institution.publicId}/periods`)
        .set('Authorization', `Bearer ${token}`)
        .send(periodDto('A2'));
      expect(duplicate.status).toBe(400);
      expect(
        (
          await prisma.academicPeriod.findUniqueOrThrow({
            where: { id: response.body.id },
          })
        ).estado,
      ).toBe('ACTIVE');
    });

    it('P0: activaciones concurrentes por ambas API mantienen un solo activo', async () => {
      const token = await platformToken();
      const oldB = await fixturePeriod(tenantB.institution.id, 'B1', true);
      const periods = await Promise.all(
        Array.from({ length: 8 }, (_, i) =>
          fixturePeriod(tenantA.institution.id, `A${i}`),
        ),
      );
      const results = await Promise.all(
        periods.map((period, i) =>
          i % 2 === 0
            ? request(app.getHttpServer())
                .put(`/academic/periods/${period.id}/activate`)
                .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
            : request(app.getHttpServer())
                .patch(
                  `/institutions/${tenantA.institution.publicId}/periods/${period.id}/activate`,
                )
                .set('Authorization', `Bearer ${token}`),
        ),
      );
      expect(results.map((result) => result.status)).toEqual(
        Array(8).fill(200),
      );
      expect(
        await prisma.academicPeriod.count({
          where: { institutionId: tenantA.institution.id, estado: 'ACTIVE' },
        }),
      ).toBe(1);
      expect(
        (
          await prisma.academicPeriod.findUniqueOrThrow({
            where: { id: oldB.id },
          })
        ).estado,
      ).toBe('ACTIVE');
    });

    it('P0: crear y activar simultáneamente comparten la transición, y un fallo revierte el cierre', async () => {
      const token = await platformToken();
      const oldA = await fixturePeriod(tenantA.institution.id, 'A1', true);
      const nextA = await fixturePeriod(tenantA.institution.id, 'A2');
      const oldB = await fixturePeriod(tenantB.institution.id, 'B1', true);
      const url = `/institutions/${tenantA.institution.publicId}/periods`;
      // Invalid enum fails at Prisma creation, after the transactional close.
      const failed = await request(app.getHttpServer())
        .post(url)
        .set('Authorization', `Bearer ${token}`)
        .send({ ...periodDto('invalid'), tipo: 'INVALID' });
      expect(failed.status).toBeGreaterThanOrEqual(400);
      expect(
        (
          await prisma.academicPeriod.findUniqueOrThrow({
            where: { id: oldA.id },
          })
        ).estado,
      ).toBe('ACTIVE');
      const [created, activated] = await Promise.all([
        request(app.getHttpServer())
          .post(url)
          .set('Authorization', `Bearer ${token}`)
          .send(periodDto('A3')),
        request(app.getHttpServer())
          .put(`/academic/periods/${nextA.id}/activate`)
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`),
      ]);
      expect([created.status, activated.status]).toEqual([201, 200]);
      expect(
        await prisma.academicPeriod.count({
          where: { institutionId: tenantA.institution.id, estado: 'ACTIVE' },
        }),
      ).toBe(1);
      expect(
        (
          await prisma.academicPeriod.findUniqueOrThrow({
            where: { id: oldB.id },
          })
        ).estado,
      ).toBe('ACTIVE');
    });

    it('P0: plataforma requiere colegio correcto y secretaría no puede administrar plataforma', async () => {
      const token = await platformToken();
      const oldB = await fixturePeriod(tenantB.institution.id, 'B1', true);
      const url = `/institutions/${tenantA.institution.publicId}/periods/${oldB.id}/activate`;
      expect(
        (
          await request(app.getHttpServer())
            .patch(url)
            .set('Authorization', `Bearer ${token}`)
        ).status,
      ).toBe(404);
      expect(
        (
          await request(app.getHttpServer())
            .patch(url)
            .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        ).status,
      ).toBe(403);
      expect(
        (
          await request(app.getHttpServer())
            .put(`/academic/periods/${oldB.id}/activate`)
            .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        ).status,
      ).toBe(404);
      expect(
        (
          await request(app.getHttpServer())
            .put(`/academic/periods/${oldB.id}/activate`)
            .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        ).status,
      ).toBe(403);
      expect(
        (
          await prisma.academicPeriod.findUniqueOrThrow({
            where: { id: oldB.id },
          })
        ).estado,
      ).toBe('ACTIVE');
    });

    it('SECRETARIA puede crear un periodo → 201', async () => {
      const res = await request(app.getHttpServer())
        .post('/academic/periods')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({
          nombre: 'Primer Semestre 2026',
          codigo: 'S1-2026',
          fechaInicio: '2026-01-15',
          fechaFin: '2026-06-30',
        });

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('id');
      expect(res.body.nombre).toBe('Primer Semestre 2026');
      expect(res.body.codigo).toBe('S1-2026');
      expect(res.body.estado).toBe('DRAFT');
      expect(res.body.institutionId).toBe(tenantA.institution.id);
    });

    it('Activar un periodo y luego activar otro cierra el primero automáticamente', async () => {
      // Crear dos periodos
      const p1 = await request(app.getHttpServer())
        .post('/academic/periods')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({
          nombre: 'Periodo 1',
          codigo: 'P1',
          fechaInicio: '2026-01-01',
          fechaFin: '2026-06-30',
        });

      const p2 = await request(app.getHttpServer())
        .post('/academic/periods')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({
          nombre: 'Periodo 2',
          codigo: 'P2',
          fechaInicio: '2026-07-01',
          fechaFin: '2026-12-31',
        });

      // Activar el primero
      const act1 = await request(app.getHttpServer())
        .put(`/academic/periods/${p1.body.id}/activate`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);

      expect(act1.status).toBe(200);
      expect(act1.body.estado).toBe('ACTIVE');

      // Activar el segundo → el primero debe quedar CLOSED
      const act2 = await request(app.getHttpServer())
        .put(`/academic/periods/${p2.body.id}/activate`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);

      expect(act2.status).toBe(200);
      expect(act2.body.estado).toBe('ACTIVE');

      // Verificar que periodo 1 fue cerrado
      const check = await request(app.getHttpServer())
        .get(`/academic/periods/${p1.body.id}`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);

      expect(check.status).toBe(200);
      expect(check.body.estado).toBe('CLOSED');
    });

    it('Listar periodos → 200', async () => {
      await request(app.getHttpServer())
        .post('/academic/periods')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({
          nombre: 'Periodo único',
          codigo: 'PU',
          fechaInicio: '2026-01-01',
          fechaFin: '2026-12-31',
        });

      const res = await request(app.getHttpServer())
        .get('/academic/periods')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('data');
      expect(res.body.data.length).toBe(1);
    });

    it('Código de periodo duplicado en misma institución → 500 (unique constraint)', async () => {
      await request(app.getHttpServer())
        .post('/academic/periods')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({
          nombre: 'Periodo X',
          codigo: 'DUP',
          fechaInicio: '2026-01-01',
          fechaFin: '2026-06-30',
        });

      const res = await request(app.getHttpServer())
        .post('/academic/periods')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({
          nombre: 'Periodo Y',
          codigo: 'DUP',
          fechaInicio: '2026-07-01',
          fechaFin: '2026-12-31',
        });

      // Prisma unique constraint violation
      expect(res.status).toBeGreaterThanOrEqual(400);
    });

    it('PROFESOR no puede crear periodos → 403', async () => {
      const res = await request(app.getHttpServer())
        .post('/academic/periods')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`)
        .send({
          nombre: 'Periodo prohibido',
          codigo: 'PP',
          fechaInicio: '2026-01-01',
          fechaFin: '2026-12-31',
        });

      expect(res.status).toBe(403);
    });
  });

  // ─── Tenant isolation ───────────────────────────────────────────────────

  describe('Tenant isolation', () => {
    it('SECRETARIA de institución A no ve grados de institución B', async () => {
      // Crear grado en B
      await request(app.getHttpServer())
        .post('/academic/grades')
        .set('Authorization', `Bearer ${tenantB.secretariaToken}`)
        .send({ nombre: 'Grado exclusivo B' });

      // Listar desde A
      const res = await request(app.getHttpServer())
        .get('/academic/grades')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);

      expect(res.status).toBe(200);
      const nombres = (res.body.data as { nombre: string }[]).map(
        (g) => g.nombre,
      );
      expect(nombres).not.toContain('Grado exclusivo B');
    });

    it('SECRETARIA de institución A no ve materias de institución B', async () => {
      await request(app.getHttpServer())
        .post('/academic/subjects')
        .set('Authorization', `Bearer ${tenantB.secretariaToken}`)
        .send({ nombre: 'Biología B' });

      const res = await request(app.getHttpServer())
        .get('/academic/subjects')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);

      expect(res.status).toBe(200);
      const nombres = (res.body.data as { nombre: string }[]).map(
        (s) => s.nombre,
      );
      expect(nombres).not.toContain('Biología B');
    });

    it('SECRETARIA de institución A no ve periodos de institución B', async () => {
      await request(app.getHttpServer())
        .post('/academic/periods')
        .set('Authorization', `Bearer ${tenantB.secretariaToken}`)
        .send({
          nombre: 'Periodo B',
          codigo: 'PB',
          fechaInicio: '2026-01-01',
          fechaFin: '2026-12-31',
        });

      const res = await request(app.getHttpServer())
        .get('/academic/periods')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);

      expect(res.status).toBe(200);
      const nombres = (res.body.data as { nombre: string }[]).map(
        (p) => p.nombre,
      );
      expect(nombres).not.toContain('Periodo B');
    });

    it('SECRETARIA de institución A no ve grupos de institución B', async () => {
      const gradeB = await request(app.getHttpServer())
        .post('/academic/grades')
        .set('Authorization', `Bearer ${tenantB.secretariaToken}`)
        .send({ nombre: 'Grado B' });

      await request(app.getHttpServer())
        .post('/academic/groups')
        .set('Authorization', `Bearer ${tenantB.secretariaToken}`)
        .send({ nombre: 'Grupo secreto B', gradeId: gradeB.body.id });

      const res = await request(app.getHttpServer())
        .get('/academic/groups')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);

      expect(res.status).toBe(200);
      const nombres = (res.body.data as { nombre: string }[]).map(
        (g) => g.nombre,
      );
      expect(nombres).not.toContain('Grupo secreto B');
    });
  });
});
