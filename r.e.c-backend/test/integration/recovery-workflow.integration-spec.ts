import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../../src/app.module';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';

const password = 'Test1234!';
const hash = bcrypt.hashSync(password, 10);
const date = (offset: number) => new Date(Date.now() + offset * 86_400_000);

describe('Recovery workflow and academic scope', () => {
  let app: INestApplication<App>;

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
  afterAll(async () => {
    await app?.close();
  });

  async function fixture() {
    const key = randomUUID();
    const institution = await prisma.institution.create({
      data: { nombre: 'Colegio prueba', slug: key },
    });
    const institutionId = institution.id;
    const createUser = (
      role: 'ESTUDIANTE' | 'PROFESOR' | 'SECRETARIA',
      name: string,
    ) =>
      prisma.user.create({
        data: {
          institutionId,
          role,
          nombres: name,
          apellidos: 'Prueba',
          email: `${name.toLowerCase()}.${key}@test.edu`,
          password: hash,
        },
      });
    const [student, teacher, otherTeacher, secretary] = await Promise.all([
      createUser('ESTUDIANTE', 'Estudiante'),
      createUser('PROFESOR', 'Docente'),
      createUser('PROFESOR', 'Otro'),
      createUser('SECRETARIA', 'Secretaria'),
    ]);
    const period = await prisma.academicPeriod.create({
      data: {
        institutionId,
        nombre: 'Actual',
        codigo: key,
        tipo: 'TERM',
        estado: 'ACTIVE',
        fechaInicio: date(-30),
        fechaFin: date(30),
      },
    });
    const oldPeriod = await prisma.academicPeriod.create({
      data: {
        institutionId,
        nombre: 'Anterior',
        codigo: key + '-old',
        tipo: 'TERM',
        estado: 'CLOSED',
        fechaInicio: date(-120),
        fechaFin: date(-31),
      },
    });
    await prisma.recoveryConfig.create({
      data: { academicPeriodId: period.id, startAt: date(-1), endAt: date(1) },
    });
    const grade = await prisma.grade.create({
      data: { institutionId, nombre: key },
    });
    const group = await prisma.group.create({
      data: { institutionId, gradeId: grade.id, nombre: '10A' },
    });
    const oldGroup = await prisma.group.create({
      data: { institutionId, gradeId: grade.id, nombre: '10B' },
    });
    const subject = await prisma.subject.create({
      data: { institutionId, nombre: 'Matemáticas' },
    });
    const otherSubject = await prisma.subject.create({
      data: { institutionId, nombre: 'Historia' },
    });
    for (const g of [group, oldGroup]) {
      await prisma.groupSubject.create({
        data: { groupId: g.id, subjectId: subject.id },
      });
    }
    await prisma.teacherAssignment.createMany({
      data: [
        { groupId: group.id, subjectId: subject.id, teacherId: teacher.id },
        {
          groupId: oldGroup.id,
          subjectId: subject.id,
          teacherId: otherTeacher.id,
        },
      ],
    });
    const old = await prisma.studentGroup.create({
      data: {
        studentId: student.id,
        groupId: oldGroup.id,
        academicPeriodId: oldPeriod.id,
        status: 'CLOSED',
        endedAt: date(-31),
      },
    });
    const active = await prisma.studentGroup.create({
      data: {
        studentId: student.id,
        groupId: group.id,
        academicPeriodId: period.id,
      },
    });
    const create = (
      teacherId = teacher.id,
      subjectId = subject.id,
      status: 'PENDING' | 'COMPLETED' = 'PENDING',
      deletedAt?: Date,
    ) =>
      prisma.recoveryRequest.create({
        data: {
          studentId: student.id,
          teacherId,
          groupId: group.id,
          subjectId,
          reason: 'Apoyo académico de prueba',
          status,
          finalScore: status === 'COMPLETED' ? 4 : null,
          deletedAt,
        },
      });
    const token = async (email: string) => {
      const login = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email, password });
      expect(login.status).toBe(201);
      return 'Bearer ' + String(login.body.access_token);
    };
    return {
      institutionId,
      student,
      teacher,
      otherTeacher,
      secretary,
      period,
      old,
      active,
      group,
      oldGroup,
      subject,
      otherSubject,
      create,
      token,
    };
  }

  it('P0 creates formal requests only from active current enrollment; rejects withdrawn and ended enrollments', async () => {
    const f = await fixture();
    const auth = await f.token(f.student.email);
    const send = () =>
      request(app.getHttpServer())
        .post('/recovery/requests')
        .set('Authorization', auth)
        .send({
          subjectId: f.subject.id,
          type: 'RECOVERY',
          reason: 'Necesito recuperación formal',
        });
    const valid = await send();
    expect(valid.status).toBe(201);
    expect(valid.body.groupId).toBe(f.group.id);
    expect(valid.body.teacherId).toBe(f.teacher.id);
    await prisma.studentGroup.update({
      where: { id: f.active.id },
      data: { status: 'WITHDRAWN', endedAt: date(0) },
    });
    expect((await send()).status).toBe(400);
    await prisma.studentGroup.update({
      where: { id: f.active.id },
      data: { status: 'ACTIVE' },
    });
    expect((await send()).status).toBe(400);
  });

  it('P0 teacher statistics are limited to their own requests and ignore cancelled records', async () => {
    const f = await fixture();
    await f.create(f.teacher.id, f.subject.id, 'COMPLETED');
    await f.create(f.otherTeacher.id, f.otherSubject.id, 'PENDING');
    await f.create(f.teacher.id, f.subject.id, 'PENDING', date(0));
    const teacherAuth = await f.token(f.teacher.email);
    const secretaryAuth = await f.token(f.secretary.email);
    const byStudent = await request(app.getHttpServer())
      .get(`/recovery/stats/students/${f.student.id}`)
      .set('Authorization', teacherAuth);
    expect(byStudent.status).toBe(200);
    expect(byStudent.body).toMatchObject({
      total: 1,
      statusBreakdown: { COMPLETED: 1 },
      avgFinalScore: 4,
    });
    expect(byStudent.body.statusBreakdown).toEqual({ COMPLETED: 1 });
    const byGroup = await request(app.getHttpServer())
      .get(`/recovery/stats/groups/${f.group.id}`)
      .set('Authorization', secretaryAuth);
    expect(byGroup.status).toBe(200);
    expect(byGroup.body).toMatchObject({
      total: 2,
      statusBreakdown: { COMPLETED: 1, PENDING: 1 },
      approvalRate: 50,
    });
  });

  it('P0 deleted parent cannot be edited or receive attachments; validates activity date updates', async () => {
    const f = await fixture();
    const auth = await f.token(f.teacher.email);
    const parent = await f.create();
    const activity = await prisma.recoveryActivity.create({
      data: {
        requestId: parent.id,
        teacherId: f.teacher.id,
        title: 'Taller',
        description: 'Prueba',
        startAt: date(1),
        dueAt: date(3),
      },
    });
    const patch = (body: object) =>
      request(app.getHttpServer())
        .patch(`/recovery/activities/${activity.id}`)
        .set('Authorization', auth)
        .send(body);
    expect((await patch({ dueAt: date(2).toISOString() })).status).toBe(200);
    expect((await patch({ dueAt: date(-1).toISOString() })).status).toBe(400);
    await prisma.recoveryRequest.update({
      where: { id: parent.id },
      data: { deletedAt: date(0) },
    });
    expect((await patch({ status: 'IN_PROGRESS' })).status).toBe(404);
    const upload = await request(app.getHttpServer())
      .post(`/recovery/activities/${activity.id}/attachment`)
      .set('Authorization', auth)
      .attach('archivo', Buffer.from('test'), {
        filename: 'demo.txt',
        contentType: 'text/plain',
      });
    expect(upload.status).toBe(404);
    expect(
      await prisma.recoveryActivityAttachment.count({
        where: { activityId: activity.id },
      }),
    ).toBe(0);
  });

  it('P0 invalid paging is rejected with 400 instead of Prisma errors; results stay paginated', async () => {
    const f = await fixture();
    const auth = await f.token(f.student.email);
    const list = (query: string) =>
      request(app.getHttpServer())
        .get('/recovery/requests/my' + query)
        .set('Authorization', auth);
    for (const query of [
      '?page=abc',
      '?page=0',
      '?limit=-1',
      '?page=1.5',
      '?limit=101',
    ]) {
      expect((await list(query)).status).toBe(400);
    }
    await f.create();
    await f.create();
    const page = await list('?page=2&limit=1');
    expect(page.status).toBe(200);
    expect(page.body.meta).toEqual({
      total: 2,
      page: 2,
      limit: 1,
      totalPages: 2,
    });
    expect(page.body.data).toHaveLength(1);
  });

  it('formal window gates student/teacher writes, but preserves results for student, teacher and Secretaría after closing', async () => {
    const f = await fixture();
    const [student, teacher, secretary] = await Promise.all([
      f.token(f.student.email),
      f.token(f.teacher.email),
      f.token(f.secretary.email),
    ]);
    const config = (startAt: Date, endAt: Date) =>
      prisma.recoveryConfig.update({
        where: { academicPeriodId: f.period.id },
        data: { startAt, endAt },
      });
    const create = () =>
      request(app.getHttpServer())
        .post('/recovery/requests')
        .set('Authorization', student)
        .send({
          subjectId: f.subject.id,
          type: 'RECOVERY',
          reason: 'Necesito recuperación formal',
        });
    await config(date(1), date(2));
    expect((await create()).status).toBe(400);
    await config(date(-1), date(1));
    const submitted = await create();
    expect(submitted.status).toBe(201);
    const id = Number(submitted.body.id);
    const status = (value: string, finalScore?: number) =>
      request(app.getHttpServer())
        .patch(`/recovery/requests/${id}/status`)
        .set('Authorization', teacher)
        .send({ status: value, finalScore });
    expect((await status('APPROVED')).status).toBe(200);
    expect((await status('COMPLETED', 4)).status).toBe(200);
    await config(date(-2), date(-1));
    expect((await create()).status).toBe(400);
    expect((await status('PENDING')).status).toBe(400);
    for (const [auth, url] of [
      [student, '/recovery/requests/my'],
      [teacher, `/recovery/groups/${f.group.id}/requests`],
      [secretary, `/recovery/groups/${f.group.id}/requests`],
    ]) {
      const history = await request(app.getHttpServer())
        .get(url)
        .set('Authorization', auth);
      expect(history.status).toBe(200);
      expect(history.body.data).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id, status: 'COMPLETED', finalScore: 4 }),
        ]),
      );
    }
  });
});
