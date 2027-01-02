import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { Prisma } from '@prisma/client';
import { lockInstitution } from '../../src/common/institution-lock';
import { lockUserSecurity } from '../../src/auth/user-security-lock';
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

  async function fixture(freeMessagingEnabled = true) {
    const key = randomUUID();
    const institution = await prisma.institution.create({
      data: { nombre: 'Colegio prueba', slug: key, freeMessagingEnabled },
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

  it('T-012 closed school retains academic activities, file access and status changes', async () => {
    const f = await fixture(false);
    const parent = await f.create();
    const [teacher, student] = await Promise.all([
      f.token(f.teacher.email),
      f.token(f.student.email),
    ]);
    const id = parent.id;
    const post = (url: string, body: object, token = teacher) =>
      request(app.getHttpServer())
        .post(url)
        .set('Authorization', token)
        .send(body);
    expect(
      (
        await post(
          `/recovery/requests/${id}/messages`,
          { body: 'Bloqueado' },
          student,
        )
      ).status,
    ).toBe(403);
    const approval = await request(app.getHttpServer())
      .patch(`/recovery/requests/${id}/status`)
      .set('Authorization', teacher)
      .send({ status: 'APPROVED' });
    expect(approval.status).toBe(200);
    const activity = await post(`/recovery/requests/${id}/activities`, {
      title: 'Actividad sintética',
      description: 'Ejercicio curricular',
      activityType: 'HOMEWORK',
      dueAt: date(1).toISOString(),
    });
    expect(activity.status).toBe(201);
    const attachment = `/recovery/activities/${activity.body.id}/attachment`;
    const uploaded = await request(app.getHttpServer())
      .post(attachment)
      .set('Authorization', teacher)
      .attach('archivo', Buffer.from('%PDF-1.7 sintético'), {
        filename: 'ensayo.pdf',
        contentType: 'application/pdf',
      });
    expect(uploaded.status).toBe(201);
    expect(
      (
        await request(app.getHttpServer())
          .get(attachment)
          .set('Authorization', student)
      ).status,
    ).toBe(200);
    expect(
      await prisma.recoveryMessage.count({ where: { requestId: id } }),
    ).toBe(0);
  });

  // Pause a competing transaction after its change, before commit. The
  // request must wait for the relevant lock, then authorize fresh state.
  async function race<T>(
    change: (tx: Prisma.TransactionClient) => Promise<unknown>,
    operation: () => PromiseLike<T>,
  ) {
    let ready!: () => void;
    let release!: () => void;
    const acquired = new Promise<void>((resolve) => {
      ready = resolve;
    });
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const writer = prisma.$transaction(
      async (tx) => {
        await change(tx);
        ready();
        await gate;
      },
      { timeout: 12_000 },
    );
    await Promise.race([acquired, writer]);
    const pending = Promise.resolve(operation());
    try {
      await Promise.race([
        pending,
        new Promise((resolve) => setTimeout(resolve, 750)),
      ]);
    } finally {
      release();
      await writer;
    }
    return pending;
  }

  it('P0 ambiguous active periods never choose a recovery window, schedule or current inbox', async () => {
    const f = await fixture();
    const b = await fixture();
    const [secretary, teacher, student, otherSchool] = await Promise.all([
      f.token(f.secretary.email),
      f.token(f.teacher.email),
      f.token(f.student.email),
      b.token(b.secretary.email),
    ]);
    const get = (url: string, auth = secretary) =>
      request(app.getHttpServer()).get(url).set('Authorization', auth);
    const config = (auth: string, periodId?: number) =>
      request(app.getHttpServer())
        .post('/recovery/config')
        .set('Authorization', auth)
        .send({
          startAt: date(-2).toISOString(),
          endAt: date(2).toISOString(),
          ...(periodId === undefined
            ? {}
            : { expectedAcademicPeriodId: periodId }),
        });
    const upload = (auth: string, body: string) =>
      request(app.getHttpServer())
        .post('/recovery/schedule')
        .set('Authorization', auth)
        .attach('horario', Buffer.from(body), {
          filename: 'horario.pdf',
          contentType: 'application/pdf',
        });
    const inbox = (body: object, auth = secretary) =>
      request(app.getHttpServer())
        .post('/recovery/requests/pending/search')
        .set('Authorization', auth)
        .send(body);
    const create = () =>
      request(app.getHttpServer())
        .post('/recovery/requests')
        .set('Authorization', student)
        .send({
          subjectId: f.subject.id,
          type: 'RECOVERY',
          reason: 'Apoyo de prueba',
        });
    const parent = await f.create();
    const historical = await prisma.recoveryRequest.create({
      data: {
        studentId: f.student.id,
        teacherId: f.otherTeacher.id,
        groupId: f.oldGroup.id,
        subjectId: f.subject.id,
        reason: 'Caso histórico',
        requestedAt: date(-40),
      },
    });
    expect((await upload(secretary, '%PDF-1.7 original')).status).toBe(201);
    // Simulate inconsistent imported state, outside the normal API transition
    // which serializes on the institution and closes the former period.
    const second = await prisma.academicPeriod.create({
      data: {
        institutionId: f.institutionId,
        nombre: 'Otro activo',
        codigo: 'duplicated-active',
        tipo: 'TERM',
        estado: 'ACTIVE',
        fechaInicio: date(-10),
        fechaFin: date(50),
      },
    });
    await prisma.recoveryConfig.create({
      data: { academicPeriodId: second.id, startAt: date(-3), endAt: date(3) },
    });
    await prisma.studentGroup.create({
      data: {
        studentId: f.student.id,
        groupId: f.group.id,
        academicPeriodId: second.id,
      },
    });
    const where = { academicPeriodId: { in: [f.period.id, second.id] } };
    const readConfigs = () =>
      prisma.recoveryConfig.findMany({
        where,
        orderBy: { id: 'asc' },
      });
    const readSchedules = () =>
      prisma.recoverySchedule.findMany({
        where,
        orderBy: { id: 'asc' },
      });
    const readRequests = () =>
      prisma.recoveryRequest.findMany({
        where: { studentId: f.student.id },
        orderBy: { id: 'asc' },
      });
    const readAudit = () =>
      prisma.auditLog.count({
        where: { institutionId: f.institutionId },
      });
    const readNotifications = () =>
      prisma.notification.count({
        where: {
          userId: { in: [f.student.id, f.teacher.id, f.otherTeacher.id] },
        },
      });
    const configs = await readConfigs();
    const schedules = await readSchedules();
    const requests = await readRequests();
    const audits = await readAudit();
    const notifications = await readNotifications();
    const result = [
      await get('/recovery/config'),
      await get('/recovery/schedule'),
      await config(secretary),
      await config(secretary, f.period.id),
      await config(secretary, second.id),
      await upload(secretary, '%PDF-1.7 rejected'),
      await create(),
      await request(app.getHttpServer())
        .patch(`/recovery/requests/${parent.id}/status`)
        .set('Authorization', teacher)
        .send({ status: 'APPROVED' }),
      await get('/recovery/dashboard-summary', teacher),
      await get('/recovery/dashboard-summary', student),
      await inbox({}),
      await inbox({ band: 'WITHIN' }),
    ];
    expect(result.map((r) => r.status)).toEqual(Array(result.length).fill(409));
    expect(await readConfigs()).toEqual(configs);
    expect(await readSchedules()).toEqual(schedules);
    expect(await readRequests()).toEqual(requests);
    expect(await readAudit()).toBe(audits);
    expect(await readNotifications()).toBe(notifications);
    expect(
      await fs.readFile(
        path.join(process.cwd(), 'uploads', 'recovery', schedules[0].filePath),
        'utf8',
      ),
    ).toBe('%PDF-1.7 original');
    // No period is needed for history/counts or explicit Secretaría action.
    expect((await get('/recovery/pending-count')).body.pending).toBe(2);
    expect((await get('/recovery/requests/my', student)).body.data).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: parent.id })]),
    );
    expect(
      (await get('/recovery/config', otherSchool)).body.academicPeriodId,
    ).toBe(b.period.id);
    expect((await config(otherSchool, b.period.id)).status).toBe(201);
    expect((await inbox({}, otherSchool)).body.period.id).toBe(b.period.id);
    expect(
      (
        await request(app.getHttpServer())
          .patch(`/recovery/requests/${historical.id}/status`)
          .set('Authorization', secretary)
          .send({ status: 'APPROVED' })
      ).status,
    ).toBe(200);
    // Explicit authorized correction restores the original active period.
    expect(
      (
        await request(app.getHttpServer())
          .put(`/academic/periods/${second.id}/close`)
          .set('Authorization', secretary)
      ).status,
    ).toBe(200);
    expect((await get('/recovery/config')).body.academicPeriodId).toBe(
      f.period.id,
    );
    expect((await get('/recovery/schedule')).body).toEqual(
      Buffer.from('%PDF-1.7 original'),
    );
    expect(
      (await get('/recovery/dashboard-summary', teacher)).body.window
        .academicPeriodId,
    ).toBe(f.period.id);
    expect((await inbox({})).body.period.id).toBe(f.period.id);
    expect((await config(secretary, second.id)).status).toBe(409);
    expect((await create()).status).toBe(201);
    expect(
      await prisma.recoveryConfig.findUnique({
        where: { academicPeriodId: second.id },
      }),
    ).toEqual(configs.find((c) => c.academicPeriodId === second.id));
  });

  it('P0 race create must wait for formal window closure with no request or notification', async () => {
    const f = await fixture();
    const auth = await f.token(f.student.email);
    const response = await race(
      async (tx) => {
        await lockInstitution(tx, f.institutionId);
        await tx.recoveryConfig.update({
          where: { academicPeriodId: f.period.id },
          data: { startAt: date(-2), endAt: date(-1) },
        });
      },
      () =>
        request(app.getHttpServer())
          .post('/recovery/requests')
          .set('Authorization', auth)
          .send({
            subjectId: f.subject.id,
            type: 'RECOVERY',
            reason: 'Carrera de cierre',
          }),
    );
    expect(response.status).toBe(400);
    expect(
      await prisma.recoveryRequest.count({
        where: { studentId: f.student.id },
      }),
    ).toBe(0);
    expect(
      await prisma.notification.count({ where: { userId: f.teacher.id } }),
    ).toBe(0);
  });

  it('P0 race status must wait for concurrent enrollment withdrawal, preserving pending history', async () => {
    const f = await fixture();
    const parent = await f.create();
    const auth = await f.token(f.teacher.email);
    const response = await race(
      async (tx) => {
        await lockUserSecurity(tx, [f.secretary.id, f.student.id]);
        await lockInstitution(tx, f.institutionId, 'shared');
        await tx.studentGroup.update({
          where: { id: f.active.id },
          data: { status: 'WITHDRAWN', endedAt: date(0) },
        });
      },
      () =>
        request(app.getHttpServer())
          .patch(`/recovery/requests/${parent.id}/status`)
          .set('Authorization', auth)
          .send({ status: 'APPROVED' }),
    );
    expect(response.status).toBe(403);
    expect(
      await prisma.recoveryRequest.findUnique({ where: { id: parent.id } }),
    ).toMatchObject({ status: 'PENDING', deletedAt: null });
    expect(
      await prisma.notification.count({ where: { userId: f.student.id } }),
    ).toBe(0);
  });

  it('P0 race student cancellation must not erase a concurrently approved request', async () => {
    const f = await fixture();
    const parent = await f.create();
    const auth = await f.token(f.student.email);
    const response = await race(
      async (tx) => {
        await tx.recoveryRequest.update({
          where: { id: parent.id },
          data: { status: 'APPROVED' },
        });
      },
      () =>
        request(app.getHttpServer())
          .delete(`/recovery/requests/${parent.id}`)
          .set('Authorization', auth),
    );
    expect(response.status).toBe(403);
    expect(
      await prisma.recoveryRequest.findUnique({ where: { id: parent.id } }),
    ).toMatchObject({ status: 'APPROVED', deletedAt: null });
    expect(
      await prisma.notification.count({ where: { userId: f.teacher.id } }),
    ).toBe(0);
  });

  it('P0 race message must wait for concurrently retired curriculum, without persisting or notifying', async () => {
    const f = await fixture();
    const parent = await f.create();
    const auth = await f.token(f.teacher.email);
    const response = await race(
      async (tx) => {
        await lockInstitution(tx, f.institutionId);
        await tx.groupSubject.updateMany({
          where: { groupId: f.group.id, subjectId: f.subject.id },
          data: { isActive: false },
        });
      },
      () =>
        request(app.getHttpServer())
          .post(`/recovery/requests/${parent.id}/messages`)
          .set('Authorization', auth)
          .send({ body: 'No debe persistir' }),
    );
    expect(response.status).toBe(403);
    expect(
      await prisma.recoveryMessage.count({ where: { requestId: parent.id } }),
    ).toBe(0);
    expect(
      await prisma.notification.count({ where: { userId: f.student.id } }),
    ).toBe(0);
  });

  it('P0 race create must wait behind a direct subject archive', async () => {
    const f = await fixture();
    const auth = await f.token(f.student.email);
    const response = await race(
      async (tx) => {
        await tx.subject.update({
          where: { id: f.subject.id },
          data: { deletedAt: date(0) },
        });
      },
      () =>
        request(app.getHttpServer())
          .post('/recovery/requests')
          .set('Authorization', auth)
          .send({
            subjectId: f.subject.id,
            type: 'RECOVERY',
            reason: 'Materia archivada',
          }),
    );
    expect(response.status).toBe(400);
    expect(
      await prisma.recoveryRequest.count({
        where: { studentId: f.student.id },
      }),
    ).toBe(0);
  });

  async function activityFor(
    f: Awaited<ReturnType<typeof fixture>>,
    requestId: number,
  ) {
    return prisma.recoveryActivity.create({
      data: {
        requestId,
        teacherId: f.teacher.id,
        title: 'Taller de prueba',
        description: 'Actividad sintética',
        dueAt: date(2),
      },
    });
  }

  it('P0 child race create waits for request rejection, leaving no child or notification', async () => {
    const f = await fixture();
    const parent = await f.create();
    const auth = await f.token(f.teacher.email);
    const response = await race(
      async (tx) => {
        await tx.recoveryRequest.update({
          where: { id: parent.id },
          data: { status: 'REJECTED' },
        });
      },
      () =>
        request(app.getHttpServer())
          .post(`/recovery/requests/${parent.id}/activities`)
          .set('Authorization', auth)
          .send({
            title: 'Taller de refuerzo',
            description: 'Actividad sintética',
            activityType: 'HOMEWORK',
            dueAt: date(2).toISOString(),
          }),
    );
    expect(response.status).toBe(400);
    expect(
      await prisma.recoveryActivity.count({ where: { requestId: parent.id } }),
    ).toBe(0);
    expect(
      await prisma.notification.count({ where: { userId: f.student.id } }),
    ).toBe(0);
  });

  it('P0 child race edit waits for concurrent parent cancellation', async () => {
    const f = await fixture();
    const parent = await f.create();
    const a = await activityFor(f, parent.id);
    const auth = await f.token(f.teacher.email);
    const response = await race(
      async (tx) => {
        await tx.recoveryRequest.update({
          where: { id: parent.id },
          data: { deletedAt: date(0) },
        });
      },
      () =>
        request(app.getHttpServer())
          .patch(`/recovery/activities/${a.id}`)
          .set('Authorization', auth)
          .send({ status: 'EVALUATED', score: 4.5 }),
    );
    expect(response.status).toBe(404);
    expect(
      await prisma.recoveryActivity.findUnique({ where: { id: a.id } }),
    ).toMatchObject({ status: 'PENDING', score: null });
    expect(
      await prisma.notification.count({ where: { userId: f.student.id } }),
    ).toBe(0);
  });

  it('P0 child race deletion waits for curriculum withdrawal, preserving activity', async () => {
    const f = await fixture();
    const parent = await f.create();
    const a = await activityFor(f, parent.id);
    const auth = await f.token(f.teacher.email);
    const response = await race(
      async (tx) => {
        await lockInstitution(tx, f.institutionId);
        await tx.groupSubject.updateMany({
          where: { groupId: f.group.id, subjectId: f.subject.id },
          data: { isActive: false },
        });
      },
      () =>
        request(app.getHttpServer())
          .delete(`/recovery/activities/${a.id}`)
          .set('Authorization', auth),
    );
    expect(response.status).toBe(403);
    expect(
      await prisma.recoveryActivity.findUnique({ where: { id: a.id } }),
    ).not.toBeNull();
    expect(
      await prisma.notification.count({ where: { userId: f.student.id } }),
    ).toBe(0);
  });

  it('P0 child race replacement after window closure preserves previous file and removes unpublished candidate', async () => {
    const f = await fixture();
    const parent = await f.create();
    const a = await activityFor(f, parent.id);
    const [auth, student] = await Promise.all([
      f.token(f.teacher.email),
      f.token(f.student.email),
    ]);
    const upload = (content: string) =>
      request(app.getHttpServer())
        .post(`/recovery/activities/${a.id}/attachment`)
        .set('Authorization', auth)
        .attach('archivo', Buffer.from(content), {
          filename: 'taller.txt',
          contentType: 'text/plain',
        });
    expect((await upload('Versión vigente')).status).toBe(201);
    const saved = await prisma.recoveryActivityAttachment.findUniqueOrThrow({
      where: { activityId: a.id },
    });
    const dir = path.join(
      process.cwd(),
      'uploads',
      'recovery',
      'attachments',
      `activity-${a.id}`,
    );
    const before = (await fs.readdir(dir)).sort();
    const response = await race(
      async (tx) => {
        await lockInstitution(tx, f.institutionId);
        await tx.recoveryConfig.update({
          where: { academicPeriodId: f.period.id },
          data: { startAt: date(-2), endAt: date(-1) },
        });
      },
      () => upload('Versión no autorizada'),
    );
    expect(response.status).toBe(400);
    expect(
      await prisma.recoveryActivityAttachment.findUnique({
        where: { activityId: a.id },
      }),
    ).toEqual(saved);
    expect((await fs.readdir(dir)).sort()).toEqual(before);
    const download = await request(app.getHttpServer())
      .get(`/recovery/activities/${a.id}/attachment`)
      .set('Authorization', student);
    expect(download.status).toBe(200);
    expect(download.text).toBe('Versión vigente');
  });

  it('P0 child files reject spoofed format without publishing a reference', async () => {
    const f = await fixture();
    const a = await activityFor(f, (await f.create()).id);
    const auth = await f.token(f.teacher.email);
    const fake = await request(app.getHttpServer())
      .post(`/recovery/activities/${a.id}/attachment`)
      .set('Authorization', auth)
      .attach('archivo', Buffer.from('<html>no es PDF</html>'), {
        filename: 'fake.pdf',
        contentType: 'application/pdf',
      });
    expect(fake.status).toBe(400);
    expect(
      await prisma.recoveryActivityAttachment.count({
        where: { activityId: a.id },
      }),
    ).toBe(0);
  });

  it('P0 child files reject corrupt file pointers without leaking another activity', async () => {
    const f = await fixture(),
      other = await fixture();
    const a = await activityFor(f, (await f.create()).id);
    const b = await activityFor(other, (await other.create()).id);
    const [auth, student, otherAuth] = await Promise.all([
      f.token(f.teacher.email),
      f.token(f.student.email),
      other.token(other.teacher.email),
    ]);
    const upload = (
      id: number,
      token: string,
      file: Buffer,
      mimeType: string,
      name: string,
    ) =>
      request(app.getHttpServer())
        .post(`/recovery/activities/${id}/attachment`)
        .set('Authorization', token)
        .attach('archivo', file, { filename: name, contentType: mimeType });
    expect(
      (
        await upload(
          a.id,
          auth,
          Buffer.from('Archivo propio'),
          'text/plain',
          'propio.txt',
        )
      ).status,
    ).toBe(201);
    expect(
      (
        await upload(
          b.id,
          otherAuth,
          Buffer.from('Archivo de otro colegio'),
          'text/plain',
          'ajeno.txt',
        )
      ).status,
    ).toBe(201);
    const own = await prisma.recoveryActivityAttachment.findUniqueOrThrow({
      where: { activityId: a.id },
    });
    const foreign = await prisma.recoveryActivityAttachment.findUniqueOrThrow({
      where: { activityId: b.id },
    });
    const download = () =>
      request(app.getHttpServer())
        .get(`/recovery/activities/${a.id}/attachment`)
        .set('Authorization', student);
    await prisma.recoveryActivityAttachment.update({
      where: { id: own.id },
      data: { filePath: foreign.filePath },
    });
    expect((await download()).status).toBe(404);
    await prisma.recoveryActivityAttachment.update({
      where: { id: own.id },
      data: {
        filePath: 'attachments/activity-' + a.id + '/../../' + foreign.filePath,
      },
    });
    expect((await download()).status).toBe(404);
    const root = path.join(process.cwd(), 'uploads', 'recovery');
    const alias = path.join(
      'attachments',
      `activity-${a.id}`,
      `link-${randomUUID()}.txt`,
    );
    await fs.symlink(path.join(root, foreign.filePath), path.join(root, alias));
    try {
      await prisma.recoveryActivityAttachment.update({
        where: { id: own.id },
        data: { filePath: alias },
      });
      expect((await download()).status).toBe(404);
    } finally {
      await fs.unlink(path.join(root, alias));
      await prisma.recoveryActivityAttachment.update({
        where: { id: own.id },
        data: { filePath: own.filePath },
      });
    }
    expect((await download()).text).toBe('Archivo propio');
  });

  it('P0 child failed publication audit rolls back DB reference and cleans only candidate bytes', async () => {
    const f = await fixture();
    const parent = await f.create();
    const a = await activityFor(f, parent.id);
    const auth = await f.token(f.teacher.email);
    const upload = (content: string) =>
      request(app.getHttpServer())
        .post(`/recovery/activities/${a.id}/attachment`)
        .set('Authorization', auth)
        .attach('archivo', Buffer.from(content), {
          filename: 'taller.txt',
          contentType: 'text/plain',
        });
    expect((await upload('Vigente')).status).toBe(201);
    const old = await prisma.recoveryActivityAttachment.findUniqueOrThrow({
      where: { activityId: a.id },
    });
    const dir = path.join(
      process.cwd(),
      'uploads',
      'recovery',
      'attachments',
      `activity-${a.id}`,
    );
    const before = (await fs.readdir(dir)).sort();
    await prisma.$executeRaw`CREATE FUNCTION rec34_fail_attachment_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW."tableName"='RecoveryActivityAttachment' THEN RAISE EXCEPTION 'synthetic attachment audit failure'; END IF; RETURN NEW; END $$`;
    await prisma.$executeRaw`CREATE TRIGGER rec34_fail_attachment_audit BEFORE INSERT ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION rec34_fail_attachment_audit()`;
    try {
      expect((await upload('No publicado')).status).toBe(500);
      expect(
        await prisma.recoveryActivityAttachment.findUnique({
          where: { activityId: a.id },
        }),
      ).toEqual(old);
      expect((await fs.readdir(dir)).sort()).toEqual(before);
    } finally {
      await prisma.$executeRaw`DROP TRIGGER rec34_fail_attachment_audit ON "AuditLog"`;
      await prisma.$executeRaw`DROP FUNCTION rec34_fail_attachment_audit()`;
    }
    expect((await upload('Nueva versión')).status).toBe(201);
    const current = await prisma.recoveryActivityAttachment.findUniqueOrThrow({
      where: { activityId: a.id },
    });
    expect(current.filePath).not.toBe(old.filePath);
    expect(
      await fs.readFile(
        path.join(process.cwd(), 'uploads', 'recovery', old.filePath),
        'utf8',
      ),
    ).toBe('Vigente');
    const logs = await prisma.auditLog.findMany({
      where: {
        tableName: 'RecoveryActivityAttachment',
        recordId: String(current.id),
      },
      orderBy: { id: 'asc' },
    });
    expect(logs.map((log) => log.action)).toEqual(['CREATE', 'UPDATE']);
    expect(JSON.stringify(logs)).not.toContain('taller.txt');
  });

  it('P0 child schedule files scope new uploads to period and preserve unambiguous legacy download', async () => {
    const a = await fixture(),
      b = await fixture();
    const [authA, authB] = await Promise.all([
      a.token(a.secretary.email),
      b.token(b.secretary.email),
    ]);
    const upload = (auth: string, body: Buffer) =>
      request(app.getHttpServer())
        .post('/recovery/schedule')
        .set('Authorization', auth)
        .attach('horario', body, {
          filename: 'horario.pdf',
          contentType: 'application/pdf',
        });
    const get = (auth: string) =>
      request(app.getHttpServer())
        .get('/recovery/schedule')
        .set('Authorization', auth);
    expect((await upload(authA, Buffer.from('<html>fake</html>'))).status).toBe(
      400,
    );
    expect((await upload(authA, Buffer.from('%PDF-1.7 A'))).status).toBe(201);
    expect((await upload(authB, Buffer.from('%PDF-1.7 B'))).status).toBe(201);
    const own = await prisma.recoverySchedule.findUniqueOrThrow({
      where: { academicPeriodId: a.period.id },
    });
    const foreign = await prisma.recoverySchedule.findUniqueOrThrow({
      where: { academicPeriodId: b.period.id },
    });
    expect(own.filePath).toContain(`schedules/period-${a.period.id}/`);
    expect(foreign.filePath).toContain(`schedules/period-${b.period.id}/`);
    await prisma.recoverySchedule.update({
      where: { id: own.id },
      data: { filePath: foreign.filePath },
    });
    expect((await get(authA)).status).toBe(404);
    const legacy = 'schedules/' + randomUUID() + '.pdf';
    const root = path.join(process.cwd(), 'uploads', 'recovery');
    const bytes = Buffer.from('%PDF-1.7 legado');
    await fs.writeFile(path.join(root, legacy), bytes);
    try {
      await prisma.recoverySchedule.update({
        where: { id: own.id },
        data: { filePath: legacy },
      });
      expect((await get(authA)).body).toEqual(bytes);
      await prisma.recoverySchedule.update({
        where: { id: foreign.id },
        data: { filePath: legacy },
      });
      expect((await get(authA)).status).toBe(404);
      expect((await get(authB)).status).toBe(404);
    } finally {
      await prisma.recoverySchedule.update({
        where: { id: own.id },
        data: { filePath: own.filePath },
      });
      await prisma.recoverySchedule.update({
        where: { id: foreign.id },
        data: { filePath: foreign.filePath },
      });
      await fs.unlink(path.join(root, legacy));
    }
  });

  it('P0 lifecycle writes commit one audit per mutation and preserve child history on soft deletion', async () => {
    const f = await fixture();
    const [student, teacher, secretary] = await Promise.all([
      f.token(f.student.email),
      f.token(f.teacher.email),
      f.token(f.secretary.email),
    ]);
    const created = await request(app.getHttpServer())
      .post('/recovery/requests')
      .set('Authorization', student)
      .send({
        subjectId: f.subject.id,
        type: 'RECOVERY',
        reason: 'Motivo privado del alumno',
      });
    expect(created.status).toBe(201);
    const id = Number(created.body.id);
    const status = await request(app.getHttpServer())
      .patch(`/recovery/requests/${id}/status`)
      .set('Authorization', teacher)
      .send({ status: 'APPROVED', teacherComment: 'Comentario privado' });
    expect(status.status).toBe(200);
    const msg = await request(app.getHttpServer())
      .post(`/recovery/requests/${id}/messages`)
      .set('Authorization', student)
      .send({ body: 'Gracias' });
    expect(msg.status).toBe(201);
    const cancel = await request(app.getHttpServer())
      .delete(`/recovery/requests/${id}`)
      .set('Authorization', student);
    expect(cancel.status).toBe(403);
    const removal = await request(app.getHttpServer())
      .delete(`/recovery/requests/${id}`)
      .set('Authorization', secretary);
    expect(removal.status).toBe(200);
    const row = await prisma.recoveryRequest.findUnique({ where: { id } });
    expect(row).toMatchObject({
      id,
      status: 'APPROVED',
      deletedAt: expect.any(Date),
    });
    expect(
      await prisma.recoveryMessage.count({ where: { requestId: id } }),
    ).toBe(1);
    const audit = await prisma.auditLog.findMany({
      where: {
        institutionId: f.institutionId,
        tableName: 'RecoveryRequest',
        recordId: String(id),
      },
      orderBy: { id: 'asc' },
    });
    expect(audit.map((a) => [a.action, a.userId])).toEqual([
      ['CREATE', f.student.id],
      ['UPDATE', f.teacher.id],
      ['DELETE', f.secretary.id],
    ]);
    expect(audit[1].oldValues).toMatchObject({ status: 'PENDING' });
    expect(audit[1].newValues).toMatchObject({
      status: 'APPROVED',
      hasTeacherComment: true,
    });
    expect(audit[2].newValues).toMatchObject({
      deletedAt: row!.deletedAt!.toISOString(),
    });
    expect(JSON.stringify(audit)).not.toContain('Motivo privado');
    expect(JSON.stringify(audit)).not.toContain('Comentario privado');
    expect(
      (
        await request(app.getHttpServer())
          .get(`/recovery/requests/${id}/messages`)
          .set('Authorization', student)
      ).status,
    ).toBe(404);
  });

  it('Secretaría inbox uses one school across groups, literal search, dates, withdrawals and page changes', async () => {
    const f = await fixture();
    const foreign = await fixture();
    const secretary = await f.token(f.secretary.email);
    const search = (body: object, token = secretary) =>
      request(app.getHttpServer())
        .post('/recovery/requests/pending/search')
        .set('Authorization', token)
        .send(body);
    const count = () =>
      request(app.getHttpServer())
        .get('/recovery/pending-count')
        .set('Authorization', secretary);
    expect((await search({})).body.meta.total).toBe(0);
    const original = {
      studentId: f.student.id,
      teacherId: f.teacher.id,
      groupId: f.group.id,
      subjectId: f.subject.id,
      reason: 'Apoyo escolar',
    };
    const old = await prisma.recoveryRequest.create({
      data: {
        ...original,
        groupId: f.oldGroup.id,
        teacherId: f.otherTeacher.id,
        requestedAt: date(-40),
        type: 'REINFORCEMENT',
      },
    });
    const first = await prisma.recoveryRequest.create({
      data: { ...original, requestedAt: f.period.fechaInicio },
    });
    const second = await prisma.recoveryRequest.create({
      data: { ...original, requestedAt: f.period.fechaInicio },
    });
    const end = await prisma.recoveryRequest.create({
      data: { ...original, requestedAt: f.period.fechaFin },
    });
    await foreign.create();
    await f.create(f.teacher.id, foreign.subject.id);
    // Student, teacher and group must already agree at insertion time.
    // A legacy subject or grade can still point outside the institution.
    const mixedGrade = await prisma.group.create({
      data: {
        nombre: 'Grado de otro colegio',
        institutionId: f.institutionId,
        gradeId: foreign.group.gradeId,
      },
    });
    await prisma.recoveryRequest.create({
      data: { ...original, groupId: mixedGrade.id },
    });
    await f.create(f.teacher.id, f.subject.id, 'PENDING', date(0));
    await f.create(f.teacher.id, f.subject.id, 'COMPLETED');
    expect((await count()).body.pending).toBe(4);
    const page = await search({ limit: 2 });
    expect(page.status).toBe(200);
    expect(page.headers['cache-control']).toContain('no-store');
    expect(page.body.meta).toEqual({
      total: 4,
      page: 1,
      limit: 2,
      totalPages: 2,
    });
    expect(page.body.data).toMatchObject([
      {
        id: old.id,
        band: 'BEFORE',
        currentAssignment: false,
        group: { nombre: '10B' },
        teacher: { nombres: 'Otro' },
      },
      { id: first.id, band: 'WITHIN', currentAssignment: true },
    ]);
    expect(page.body.data[0].student).toEqual({
      nombres: f.student.nombres,
      apellidos: f.student.apellidos,
    });
    expect(page.body.data[0].teacher).not.toHaveProperty('email');
    expect((await search({ page: 2, limit: 2 })).body.data).toMatchObject([
      { id: second.id },
      { id: end.id, band: 'WITHIN' },
    ]);
    const filtered = await search({
      q: '  estudiante  Prueba OTRO 10b Matemáticas ',
      band: 'BEFORE',
      type: 'REINFORCEMENT',
    });
    expect(filtered.body.meta.total).toBe(1);
    expect(filtered.body.data[0].id).toBe(old.id);
    expect((await search({ q: '%' })).body.meta.total).toBe(0);
    expect((await search({ q: '_' })).body.meta.total).toBe(0);
    expect((await search({ band: 'WITHIN' })).body.meta.total).toBe(3);
    expect((await search({ band: 'AFTER' })).body.meta.total).toBe(0);
    await prisma.studentGroup.update({
      where: { id: f.active.id },
      data: { status: 'CLOSED', endedAt: date(0) },
    });
    await prisma.recoveryRequest.update({
      where: { id: end.id },
      data: { status: 'APPROVED' },
    });
    const refreshed = await search({ page: 2, limit: 3 });
    expect(refreshed.body.meta).toMatchObject({ total: 3, page: 1 });
    expect(refreshed.body.data[1]).toMatchObject({
      id: first.id,
      currentAssignment: false,
      band: 'WITHIN',
    });
    await prisma.academicPeriod.update({
      where: { id: f.period.id },
      data: { estado: 'CLOSED' },
    });
    const closed = await search({});
    expect(closed.body.period).toBeNull();
    expect(closed.body.data[0].band).toBe('UNKNOWN');
    expect(closed.body.meta.total).toBe((await count()).body.pending);
    expect((await search({ band: 'BEFORE' })).body.meta.total).toBe(0);
  });

  it('Secretaría inbox rejects other roles and invalid or unbounded filters', async () => {
    const f = await fixture();
    const path = '/recovery/requests/pending/search';
    const post = () => request(app.getHttpServer()).post(path);
    await post().send({}).expect(401);
    for (const actor of [f.student, f.teacher]) {
      const token = await f.token(actor.email);
      await post().set('Authorization', token).send({}).expect(403);
    }
    const token = await f.token(f.secretary.email);
    for (const body of [
      { institutionId: f.institutionId },
      { status: 'COMPLETED' },
      { page: 0 },
      { limit: 101 },
      { band: 'FUTURE' },
      { type: 'UNKNOWN' },
      { q: 'a'.repeat(81) },
      { q: 'a b c d e f g' },
      { q: ['a'] },
    ]) {
      await post().set('Authorization', token).send(body).expect(400);
    }
  });

  it('P0 dashboard counts exact history and operational queue with bounded preview across grades, retirement and tenants', async () => {
    const f = await fixture(),
      foreign = await fixture();
    const [teacher, student, secretary] = await Promise.all([
      f.token(f.teacher.email),
      f.token(f.student.email),
      f.token(f.secretary.email),
    ]);
    const pending = await prisma.recoveryRequest.createManyAndReturn({
      data: Array.from({ length: 23 }, (_, i) => ({
        studentId: f.student.id,
        teacherId: f.teacher.id,
        groupId: f.group.id,
        subjectId: f.subject.id,
        reason: 'Historial sintético',
        requestedAt: new Date(Date.now() - 1000 * (23 - i)),
      })),
      select: { id: true, requestedAt: true },
    });
    const second = await prisma.group.create({
      data: {
        institutionId: f.institutionId,
        gradeId: f.group.gradeId,
        nombre: '10C',
      },
    });
    const secondStudent = await prisma.user.create({
      data: {
        institutionId: f.institutionId,
        nombres: 'Segundo',
        apellidos: 'Alumno',
        email: `second.${randomUUID()}@test.edu`,
        role: 'ESTUDIANTE',
        password: hash,
      },
    });
    await prisma.groupSubject.create({
      data: {
        groupId: second.id,
        subjectId: f.subject.id,
        academicPeriodId: f.period.id,
      },
    });
    await prisma.teacherAssignment.create({
      data: {
        groupId: second.id,
        teacherId: f.teacher.id,
        subjectId: f.subject.id,
      },
    });
    await prisma.studentGroup.create({
      data: {
        studentId: secondStudent.id,
        groupId: second.id,
        academicPeriodId: f.period.id,
      },
    });
    await prisma.recoveryRequest.createMany({
      data: Array.from({ length: 4 }, () => ({
        studentId: secondStudent.id,
        teacherId: f.teacher.id,
        groupId: second.id,
        subjectId: f.subject.id,
        reason: 'Otro grupo',
      })),
    });
    await f.create(f.teacher.id, f.subject.id, 'COMPLETED');
    await prisma.recoveryRequest.create({
      data: {
        studentId: f.student.id,
        teacherId: f.teacher.id,
        groupId: f.group.id,
        subjectId: f.subject.id,
        reason: 'Rechazada',
        status: 'REJECTED',
      },
    });
    await prisma.recoveryRequest.createMany({
      data: Array.from({ length: 3 }, () => ({
        studentId: f.student.id,
        teacherId: f.teacher.id,
        groupId: f.oldGroup.id,
        subjectId: f.subject.id,
        reason: 'Historial no operativo',
      })),
    });
    await f.create(f.otherTeacher.id, f.otherSubject.id);
    await f.create(f.teacher.id, f.subject.id, 'PENDING', date(0));
    await f.create(f.teacher.id, foreign.subject.id);
    await foreign.create();
    const get = (auth: string) =>
      request(app.getHttpServer())
        .get('/recovery/dashboard-summary')
        .set('Authorization', auth);
    const t = await get(teacher),
      s = await get(student);
    expect([t.status, s.status, (await get(secretary)).status]).toEqual([
      200, 200, 403,
    ]);
    expect(t.body).toMatchObject({
      history: {
        total: 32,
        statusBreakdown: { PENDING: 30, COMPLETED: 1, REJECTED: 1 },
      },
      currentPending: 27,
      historicalPending: 3,
      window: { academicPeriodId: f.period.id, active: true },
    });
    expect(s.body).toMatchObject({
      history: {
        total: 29,
        statusBreakdown: { PENDING: 27, COMPLETED: 1, REJECTED: 1 },
      },
      currentPending: 23,
      historicalPending: 4,
    });
    const oldest = pending
      .sort(
        (a, b) =>
          a.requestedAt.getTime() - b.requestedAt.getTime() || a.id - b.id,
      )
      .slice(0, 4)
      .map((r) => r.id);
    expect(t.body.pendingPreview.map((row: { id: number }) => row.id)).toEqual(
      oldest,
    );
    expect(s.body.pendingPreview).toEqual(
      t.body.pendingPreview.map((row: { studentName: string | null }) => ({
        ...row,
        studentName: null,
      })),
    );
    expect(t.body.pendingPreview[0].studentName).toBe('Estudiante Prueba');
    expect(s.body.pendingPreview[0].studentName).toBeNull();
    expect(t.body.pendingPreview[0]).not.toHaveProperty('reason');
    expect(t.body.pendingPreview[0]).not.toHaveProperty('student');
    await prisma.recoveryConfig.update({
      where: { academicPeriodId: f.period.id },
      data: { startAt: date(-2), endAt: date(-1) },
    });
    expect((await get(teacher)).body).toMatchObject({
      currentPending: 27,
      window: { active: false },
    });
    await prisma.groupSubject.updateMany({
      where: { groupId: f.group.id, subjectId: f.subject.id },
      data: { isActive: false },
    });
    expect((await get(teacher)).body).toMatchObject({
      history: { total: 32 },
      currentPending: 4,
      historicalPending: 26,
    });
    expect((await get(student)).body).toMatchObject({
      history: { total: 29 },
      currentPending: 0,
      historicalPending: 27,
      pendingPreview: [],
    });
  });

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
  it('P0 boundary platform control plane cannot read or write an individual recovery or feedback', async () => {
    const f = await fixture();
    const parent = await f.create();
    const admin = await prisma.user.create({
      data: {
        nombres: 'Plataforma',
        apellidos: 'Prueba',
        role: 'SUPER_ADMIN',
        email: `platform.${randomUUID()}@test.edu`,
        password: hash,
      },
    });
    const auth = await f.token(admin.email);
    const studentAuth = await f.token(f.student.email);
    const secretary = await f.token(f.secretary.email);
    const activity = await prisma.recoveryActivity.create({
      data: {
        requestId: parent.id,
        teacherId: f.teacher.id,
        title: 'Taller privado',
        description: 'Material privado',
        dueAt: date(2),
      },
    });
    const upload = await request(app.getHttpServer())
      .post(`/recovery/activities/${activity.id}/attachment`)
      .set('Authorization', await f.token(f.teacher.email))
      .attach('archivo', Buffer.from('Texto privado'), {
        filename: 'privado.txt',
        contentType: 'text/plain',
      });
    expect(upload.status).toBe(201);
    const feedback = await prisma.feedback.create({
      data: {
        studentId: f.student.id,
        teacherId: f.teacher.id,
        groupId: f.group.id,
        subjectId: f.subject.id,
        title: 'Privado',
        content: 'Observación privada',
      },
    });
    const get = (url: string, authorization = auth) =>
      request(app.getHttpServer()).get(url).set('Authorization', authorization);
    const paths = [
      `/recovery/stats/students/${f.student.id}`,
      `/recovery/requests/${parent.id}/activities`,
      `/recovery/requests/${parent.id}/messages`,
      `/recovery/activities/${activity.id}/attachment`,
      `/communication/feedback/student/${f.student.id}`,
      `/performance/groups/${f.group.id}`,
    ];
    await request(app.getHttpServer())
      .post('/recovery/requests/pending/search')
      .set('Authorization', auth)
      .send({})
      .expect(403);
    const reads = await Promise.all(paths.map((url) => get(url)));
    const message = await request(app.getHttpServer())
      .post(`/recovery/requests/${parent.id}/messages`)
      .set('Authorization', auth)
      .send({ body: 'No corresponde a plataforma' });
    const removal = await request(app.getHttpServer())
      .delete(`/communication/feedback/${feedback.id}`)
      .set('Authorization', auth);
    expect([
      ...reads.map((r) => r.status),
      message.status,
      removal.status,
    ]).toEqual([403, 403, 403, 403, 403, 403, 403, 403]);
    expect(
      await prisma.recoveryMessage.count({ where: { requestId: parent.id } }),
    ).toBe(0);
    expect(
      await prisma.feedback.findUnique({ where: { id: feedback.id } }),
    ).not.toBeNull();
    expect(
      (await get(`/recovery/requests/${parent.id}/activities`, studentAuth))
        .body,
    ).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: activity.id })]),
    );
    expect(
      (await get(`/communication/feedback/student/${f.student.id}`, secretary))
        .status,
    ).toBe(200);
    expect(
      (await get(`/recovery/activities/${activity.id}/attachment`, studentAuth))
        .text,
    ).toBe('Texto privado');
  });

  it('P0 boundary retired curriculum does not grant a group list, but assigned history remains readable', async () => {
    const f = await fixture();
    const parent = await f.create();
    const other = await f.create(f.otherTeacher.id, f.otherSubject.id);
    const teacher = await f.token(f.teacher.email);
    const otherTeacher = await f.token(f.otherTeacher.email);
    const student = await f.token(f.student.email);
    await prisma.groupSubject.updateMany({
      where: {
        groupId: { in: [f.group.id, f.oldGroup.id] },
        subjectId: f.subject.id,
      },
      data: { isActive: false },
    });
    const get = (url: string, authorization: string) =>
      request(app.getHttpServer()).get(url).set('Authorization', authorization);
    // The old group has a legacy assignment but no assigned recovery.
    const group = await get(
      `/recovery/groups/${f.oldGroup.id}/requests`,
      otherTeacher,
    );
    const stats = await get(
      `/recovery/stats/groups/${f.oldGroup.id}`,
      otherTeacher,
    );
    const writes = await Promise.all([
      request(app.getHttpServer())
        .patch(`/recovery/requests/${parent.id}/status`)
        .set('Authorization', teacher)
        .send({ status: 'APPROVED' }),
      request(app.getHttpServer())
        .post(`/recovery/requests/${parent.id}/messages`)
        .set('Authorization', teacher)
        .send({ body: 'Retirado' }),
    ]);
    expect([
      group.status,
      stats.status,
      ...writes.map((r) => r.status),
    ]).toEqual([403, 403, 403, 403]);
    const history = await get(
      `/recovery/groups/${f.group.id}/requests`,
      teacher,
    );
    expect(history.status).toBe(200);
    expect(history.body.data[0].currentAssignment).toBe(false);
    const assignedHistory = await get('/recovery/requests/assigned', teacher);
    expect(assignedHistory.body.data.map((r: { id: number }) => r.id)).toEqual([
      parent.id,
    ]);
    expect((await get('/recovery/requests/assigned', student)).status).toBe(
      403,
    );
    expect(history.body.data.map((r: { id: number }) => r.id)).toEqual([
      parent.id,
    ]);
    expect(history.body.data.map((r: { id: number }) => r.id)).not.toContain(
      other.id,
    );
    expect(
      (await get(`/recovery/requests/${parent.id}/messages`, teacher)).status,
    ).toBe(200);
    expect((await get('/recovery/requests/my', student)).body.data).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: parent.id })]),
    );
    expect(
      (await prisma.recoveryRequest.findUnique({ where: { id: parent.id } }))
        ?.status,
    ).toBe('PENDING');
  });

  it('P0 boundary withdrawn enrollment keeps personal history but cannot mutate an old request', async () => {
    const f = await fixture();
    const parent = await f.create();
    const teacher = await f.token(f.teacher.email);
    const student = await f.token(f.student.email);
    const secretary = await f.token(f.secretary.email);
    await prisma.studentGroup.update({
      where: { id: f.active.id },
      data: { status: 'WITHDRAWN', endedAt: date(0) },
    });
    const get = (url: string, authorization: string) =>
      request(app.getHttpServer()).get(url).set('Authorization', authorization);
    const write = await request(app.getHttpServer())
      .post(`/recovery/requests/${parent.id}/messages`)
      .set('Authorization', student)
      .send({ body: 'Grupo anterior' });
    const resp = await request(app.getHttpServer())
      .patch(`/recovery/requests/${parent.id}/status`)
      .set('Authorization', teacher)
      .send({ status: 'APPROVED' });
    const cancel = await request(app.getHttpServer())
      .delete(`/recovery/requests/${parent.id}`)
      .set('Authorization', student);
    expect([write.status, resp.status, cancel.status]).toEqual([403, 403, 403]);
    expect((await get('/recovery/requests/my', student)).body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: parent.id, status: 'PENDING' }),
      ]),
    );
    expect(
      (await get(`/recovery/requests/${parent.id}/messages`, student)).status,
    ).toBe(200);
    // Secretaría may resolve a historical institutional process explicitly.
    expect(
      (
        await request(app.getHttpServer())
          .patch(`/recovery/requests/${parent.id}/status`)
          .set('Authorization', secretary)
          .send({ status: 'APPROVED' })
      ).status,
    ).toBe(200);
  });

  it('P0 boundary cross-tenant related records never become valid recovery grants', async () => {
    const f = await fixture();
    const foreign = await fixture();
    const student = await f.token(f.student.email);
    const secretary = await f.token(f.secretary.email);
    const teacher = await f.token(f.teacher.email);
    await prisma.groupSubject.create({
      data: { groupId: f.group.id, subjectId: foreign.subject.id },
    });
    await prisma.teacherAssignment.create({
      data: {
        groupId: f.group.id,
        subjectId: foreign.subject.id,
        teacherId: f.teacher.id,
      },
    });
    const invalidCreate = await request(app.getHttpServer())
      .post('/recovery/requests')
      .set('Authorization', student)
      .send({
        subjectId: foreign.subject.id,
        type: 'RECOVERY',
        reason: 'No corresponde',
      });
    const valid = await f.create();
    const legacy = await f.create(f.teacher.id, foreign.subject.id);
    // Existing triggers already reject foreign teacher/student inserts; a
    // foreign subject can still be stored, and related records can be corrupt.
    await prisma.recoveryMessage.create({
      data: {
        requestId: valid.id,
        authorId: foreign.secretary.id,
        body: 'Mensaje ajeno',
      },
    });
    const badActivity = await prisma.recoveryActivity.create({
      data: {
        requestId: valid.id,
        teacherId: foreign.teacher.id,
        title: 'Ajena',
        description: 'Ajena',
        dueAt: date(2),
      },
    });
    const req = (url: string, auth: string) =>
      request(app.getHttpServer()).get(url).set('Authorization', auth);
    const [mine, list, detail, stats, activities, messages] = await Promise.all(
      [
        req('/recovery/requests/my', student),
        req(`/recovery/groups/${f.group.id}/requests`, secretary),
        req(`/recovery/requests/${legacy.id}/messages`, student),
        req(`/recovery/stats/students/${f.student.id}`, teacher),
        req(`/recovery/requests/${valid.id}/activities`, student),
        req(`/recovery/requests/${valid.id}/messages`, student),
      ],
    );
    expect([invalidCreate.status, detail.status]).toEqual([400, 403]);
    expect([
      mine.status,
      list.status,
      stats.status,
      activities.status,
      messages.status,
    ]).toEqual([200, 200, 200, 200, 200]);
    expect(mine.body.data.map((r: { id: number }) => r.id)).toEqual([valid.id]);
    expect(list.body.data.map((r: { id: number }) => r.id)).toEqual([valid.id]);
    expect(stats.body.total).toBe(1);
    expect(activities.body).toEqual([]);
    expect(messages.body).toEqual([]);
    expect(
      (await req(`/recovery/activities/${badActivity.id}/attachment`, student))
        .status,
    ).toBe(403);
    expect(
      await prisma.recoveryRequest.count({ where: { id: legacy.id } }),
    ).toBe(1);
  });
  it('P0 boundary pages and filters teacher history server-side, never leak other assigned requests', async () => {
    const f = await fixture();
    const target = await f.create(f.teacher.id, f.subject.id, 'COMPLETED');
    await Promise.all(Array.from({ length: 22 }, () => f.create()));
    await f.create(f.otherTeacher.id, f.otherSubject.id);
    const teacher = await f.token(f.teacher.email),
      student = await f.token(f.student.email);
    const get = (path: string, auth: string) =>
      request(app.getHttpServer()).get(path).set('Authorization', auth);
    const first = await get(
      '/recovery/requests/assigned?page=1&limit=20',
      teacher,
    );
    expect(first.status).toBe(200);
    expect(first.body.meta).toEqual({
      total: 23,
      page: 1,
      limit: 20,
      totalPages: 2,
    });
    expect(
      first.body.data.every(
        (row: { currentAssignment: boolean }) => row.currentAssignment,
      ),
    ).toBe(true);
    const filter = await get(
      '/recovery/requests/assigned?status=COMPLETED&page=1&limit=20',
      teacher,
    );
    expect(filter.body.meta.total).toBe(1);
    expect(filter.body.data[0].id).toBe(target.id);
    expect(
      (await get('/recovery/requests/assigned?status=wrong', teacher)).status,
    ).toBe(400);
    expect(
      (await get('/recovery/requests/my?status=COMPLETED', student)).body
        .data[0].id,
    ).toBe(target.id);
    expect((await get('/recovery/stats/assigned', teacher)).body).toMatchObject(
      { total: 23, statusBreakdown: { PENDING: 22, COMPLETED: 1 } },
    );
    expect((await get('/recovery/stats/assigned', student)).status).toBe(403);
  });

  it('P0 configuration concurrent initial saves across schools are unique and idempotent by period', async () => {
    const schools = await Promise.all(
      Array.from({ length: 5 }, () => fixture()),
    );
    await prisma.recoveryConfig.deleteMany({
      where: { academicPeriodId: { in: schools.map((f) => f.period.id) } },
    });
    const tokens = await Promise.all(
      schools.map((f) => f.token(f.secretary.email)),
    );
    const startAt = date(-1).toISOString(),
      endAt = date(1).toISOString();
    const results = await Promise.all(
      tokens.flatMap((auth) => [
        request(app.getHttpServer())
          .post('/recovery/config')
          .set('Authorization', auth)
          .send({ startAt, endAt }),
        request(app.getHttpServer())
          .post('/recovery/config')
          .set('Authorization', auth)
          .send({ startAt, endAt }),
      ]),
    );
    expect(results.map((r) => r.status)).toEqual(Array(10).fill(201));
    const rows = await prisma.recoveryConfig.findMany({
      where: { academicPeriodId: { in: schools.map((f) => f.period.id) } },
    });
    expect(rows).toHaveLength(5);
    expect(new Set(rows.map((r) => r.id)).size).toBe(5);
    expect(
      rows.every(
        (r) =>
          r.startAt.toISOString() === startAt &&
          r.endAt.toISOString() === endAt,
      ),
    ).toBe(true);
  });

  it('P0 configuration schedule uploads reject active content and concurrent first saves stay isolated', async () => {
    const a = await fixture(),
      b = await fixture();
    const [authA, authB] = await Promise.all([
      a.token(a.secretary.email),
      b.token(b.secretary.email),
    ]);
    const upload = (
      auth: string,
      filename: string,
      mime: string,
      body: Buffer,
    ) =>
      request(app.getHttpServer())
        .post('/recovery/schedule')
        .set('Authorization', auth)
        .attach('horario', body, { filename, contentType: mime });
    const html = await upload(
      authA,
      'horario.html',
      'text/html',
      Buffer.from('<html>Horario</html>'),
    );
    // Minimal synthetic PDF headers are sufficient for this MIME/transport test.
    const pdfA = Buffer.from('%PDF-1.7\n% colegio A synthetic'),
      pdfB = Buffer.from('%PDF-1.7\n% colegio B synthetic');
    const responses = await Promise.all([
      upload(authA, 'a.pdf', 'application/pdf', pdfA),
      upload(authB, 'b.pdf', 'application/pdf', pdfB),
      upload(authB, 'b2.pdf', 'application/pdf', pdfB),
    ]);
    expect([html.status, ...responses.map((r) => r.status)]).toEqual([
      400, 201, 201, 201,
    ]);
    const [getA, getB] = await Promise.all(
      [authA, authB].map((auth) =>
        request(app.getHttpServer())
          .get('/recovery/schedule')
          .set('Authorization', auth),
      ),
    );
    expect([getA.status, getB.status]).toEqual([200, 200]);
    expect(getA.body).toEqual(pdfA);
    expect(getB.body).toEqual(pdfB);
    expect(getA.headers['content-disposition']).toMatch(/^attachment/);
    expect(getA.headers['cache-control']).toContain('no-store');
    expect(getA.headers['x-content-type-options']).toBe('nosniff');
  });
  it('P0 configuration stale period editor must not modify the new active period', async () => {
    const f = await fixture();
    const auth = await f.token(f.secretary.email);
    const current = await request(app.getHttpServer())
      .get('/recovery/config')
      .set('Authorization', auth);
    expect(current.body.academicPeriodId).toBe(f.period.id);
    const next = await prisma.$transaction(async (tx) => {
      await tx.academicPeriod.update({
        where: { id: f.period.id },
        data: { estado: 'CLOSED' },
      });
      return tx.academicPeriod.create({
        data: {
          institutionId: f.institutionId,
          nombre: 'Siguiente',
          codigo: 'next',
          tipo: 'TERM',
          estado: 'ACTIVE',
          fechaInicio: date(-1),
          fechaFin: date(30),
        },
      });
    });
    const stale = await request(app.getHttpServer())
      .post('/recovery/config')
      .set('Authorization', auth)
      .send({
        startAt: date(-1).toISOString(),
        endAt: date(1).toISOString(),
        expectedAcademicPeriodId: f.period.id,
      });
    expect(stale.status).toBe(409);
    expect(
      await prisma.recoveryConfig.findUnique({
        where: { academicPeriodId: next.id },
      }),
    ).toBeNull();
    const fresh = await request(app.getHttpServer())
      .get('/recovery/config')
      .set('Authorization', auth);
    expect(fresh.body).toMatchObject({
      academicPeriodId: next.id,
      active: false,
      startAt: null,
      endAt: null,
    });
    const saved = await request(app.getHttpServer())
      .post('/recovery/config')
      .set('Authorization', auth)
      .send({
        startAt: date(-1).toISOString(),
        endAt: date(1).toISOString(),
        expectedAcademicPeriodId: next.id,
      });
    expect(saved.status).toBe(201);
    expect(saved.body.academicPeriodId).toBe(next.id);
  });
});
