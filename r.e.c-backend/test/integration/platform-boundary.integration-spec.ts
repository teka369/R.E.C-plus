import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';
import * as bcrypt from 'bcryptjs';
import { hashPasswordResetToken } from '../../src/auth/password-reset-token.util';

describe('Platform minimum privilege and explicit restore', () => {
  let app: INestApplication<App>;
  let adminId: number;
  let admin: string;
  const password = 'Test1234!';
  const newPassword = 'NuevoSegura2027!';
  const hash = bcrypt.hashSync(password, 10);
  const school = (label: string) =>
    prisma.institution.create({
      data: { nombre: 'Colegio sintético ' + label, slug: 'platform-' + label },
    });
  const account = (
    institutionId: number,
    label: string,
    role: 'SECRETARIA' | 'ESTUDIANTE' | 'PROFESOR',
    archived = false,
  ) =>
    prisma.user.create({
      data: {
        institutionId,
        nombres: 'Cuenta',
        apellidos: 'Sintética',
        email: label + '@test.edu',
        password: hash,
        role,
        deletedAt: archived ? new Date() : null,
      },
    });
  const login = (email: string, pw = password) =>
    request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: pw });
  const token = async (email: string) => {
    const response = await login(email);
    expect(response.status).toBe(201);
    return response.body.access_token as string;
  };
  const get = (path: string, auth = admin) =>
    request(app.getHttpServer())
      .get(path)
      .set('Authorization', 'Bearer ' + auth);
  const post = (path: string, data: object, auth = admin) =>
    request(app.getHttpServer())
      .post(path)
      .set('Authorization', 'Bearer ' + auth)
      .send(data);
  const patch = (path: string, data: object = {}, auth = admin) =>
    request(app.getHttpServer())
      .patch(path)
      .set('Authorization', 'Bearer ' + auth)
      .send(data);
  const remove = (path: string, auth = admin) =>
    request(app.getHttpServer())
      .delete(path)
      .set('Authorization', 'Bearer ' + auth);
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
    const actor = await prisma.user.create({
      data: {
        nombres: 'Admin',
        apellidos: 'Sintético',
        email: 'platform-test@test.edu',
        password: hash,
        role: 'SUPER_ADMIN',
      },
    });
    adminId = actor.id;
    admin = await token(actor.email);
  });
  afterAll(async () => {
    await app?.close();
  });

  it('platform reads school-scoped secretaries and own identity, never institutional private data', async () => {
    const a = await school('a'),
      b = await school('b');
    const secretaryA = await account(a.id, 'secretary-a', 'SECRETARIA');
    const secretaryB = await account(b.id, 'secretary-b', 'SECRETARIA');
    const student = await account(a.id, 'student-a', 'ESTUDIANTE');
    const teacher = await account(b.id, 'teacher-b', 'PROFESOR');
    const grade = await prisma.grade.create({
      data: { institutionId: b.id, nombre: '10' },
    });
    const group = await prisma.group.create({
      data: { institutionId: b.id, gradeId: grade.id, nombre: '10A' },
    });
    const subject = await prisma.subject.create({
      data: { institutionId: b.id, nombre: 'Matemáticas' },
    });
    const material = await prisma.studyMaterial.create({
      data: {
        groupId: group.id,
        subjectId: subject.id,
        teacherId: teacher.id,
        title: 'Material privado sintético',
        visibility: 'GROUP',
      },
    });
    const syllabus = await prisma.syllabus.create({
      data: {
        groupId: group.id,
        subjectId: subject.id,
        teacherId: teacher.id,
        title: 'Temario privado sintético',
      },
    });
    expect((await get('/users')).status).toBe(403);
    expect(
      (await get('/users?role=ESTUDIANTE&institutionId=' + a.id)).status,
    ).toBe(403);
    for (const [schoolId, secretary] of [
      [a.id, secretaryA],
      [b.id, secretaryB],
    ] as const) {
      const list = await get('/users?institutionId=' + schoolId);
      expect(list.status).toBe(200);
      expect(list.body.meta.total).toBe(1);
      expect(list.body.data[0]).toMatchObject({
        publicId: secretary.publicId,
        role: 'SECRETARIA',
        institutionId: schoolId,
      });
      expect(list.body.data[0]).not.toHaveProperty('codigo');
      expect(list.body.data[0]).not.toHaveProperty('password');
      const profile = await get('/users/' + secretary.publicId);
      expect(profile.status).toBe(200);
      expect(profile.body).not.toHaveProperty('codigo');
      expect(profile.body).not.toHaveProperty('password');
    }
    expect((await get('/users/me')).body).toMatchObject({
      id: adminId,
      role: 'SUPER_ADMIN',
    });
    for (const path of [
      '/users/' + student.publicId,
      '/users/' + teacher.publicId,
      '/materials/study',
      '/materials/study/' + material.id,
      '/materials/study/' + material.id + '/file',
      '/materials/syllabi',
      '/materials/syllabi/' + syllabus.id,
      '/materials/groups/' + group.id + '/info',
      '/materials/grades/' + grade.id + '/leagues',
      '/academic/groups/' + group.id + '/students',
      '/academic/students/' + student.id + '/group',
      '/academic/students/' + student.id + '/subjects',
      '/academic/teachers/' + teacher.id + '/assignments',
      '/academic/teachers/' + teacher.id + '/offerings',
      '/academic/teachers/load-summary',
      '/schedule/groups/' + group.id + '/entries',
      '/performance/groups/' + group.id,
      '/communication/messages/capability',
      '/communication/messages/inbox',
      '/communication/messages/sent',
      '/performance/students/' + student.id + '/academic',
      '/communication/feedback/student/' + student.id,
    ]) {
      expect((await get(path)).status).toBe(403);
    }
    expect(
      (await post('/materials/study/' + material.id + '/view', {})).status,
    ).toBe(403);
    expect(
      (await post('/materials/study/' + material.id + '/download', {})).status,
    ).toBe(403);
    expect(
      (
        await post('/academic/teachers/assign', {
          teacherId: teacher.id,
          groupId: group.id,
          subjectId: subject.id,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await post('/communication/messages', {
          recipientId: student.id,
          content: 'No autorizado',
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await post('/communication/notifications', {
          userId: teacher.id,
          title: 'No autorizado',
          body: 'No',
        })
      ).status,
    ).toBe(403);
    expect(await prisma.message.count({ where: { senderId: adminId } })).toBe(
      0,
    );
    expect(
      await prisma.studyMaterial.findUnique({ where: { id: material.id } }),
    ).toMatchObject({ views: 0, downloads: 0 });
    const secretaryToken = await token(secretaryB.email);
    expect(
      (await get('/materials/study/' + material.id, secretaryToken)).status,
    ).toBe(200);
    expect(
      (await get('/materials/syllabi/' + syllabus.id, secretaryToken)).status,
    ).toBe(200);
    expect(
      (await get('/users/' + teacher.publicId, secretaryToken)).status,
    ).toBe(200);
    expect(
      (await get('/users/' + student.publicId, secretaryToken)).status,
    ).toBe(400);
  });

  it('platform cannot provision student or teacher accounts, transfer, reset or remove them', async () => {
    const a = await school('a'),
      b = await school('b');
    const teacher = await account(a.id, 'teacher-a', 'PROFESOR');
    const student = await account(b.id, 'student-b', 'ESTUDIANTE');
    const old = await token(student.email);
    for (const role of ['PROFESOR', 'ESTUDIANTE', 'SUPER_ADMIN']) {
      expect(
        (
          await post('/users', {
            nombres: 'No',
            apellidos: 'Permitido',
            email: 'not-created@test.edu',
            role,
            institutionId: a.id,
            password,
          })
        ).status,
      ).toBe(403);
    }
    expect(
      (await post('/users/bulk', [{ nombres: 'No', apellidos: 'Permitido' }]))
        .status,
    ).toBe(403);
    for (const u of [teacher, student]) {
      expect(
        (await patch('/users/' + u.publicId, { nombres: 'No permitido' }))
          .status,
      ).toBe(403);
      expect(
        (await patch('/users/' + u.publicId, { institutionId: a.id })).status,
      ).toBe(403);
      expect(
        (await patch('/users/' + u.publicId + '/password', { newPassword }))
          .status,
      ).toBe(403);
      expect((await remove('/users/' + u.publicId)).status).toBe(403);
      expect(
        await prisma.user.findUnique({ where: { id: u.id } }),
      ).toMatchObject({
        nombres: u.nombres,
        institutionId: u.institutionId,
        role: u.role,
        deletedAt: null,
        authVersion: u.authVersion,
        password: u.password,
      });
    }
    expect((await get('/users/me', old)).status).toBe(200);
    const created = await post('/users', {
      nombres: 'Nueva',
      apellidos: 'Secretaria',
      email: 'created-secretary@test.edu',
      role: 'SECRETARIA',
      institutionId: a.id,
      password,
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      institutionId: a.id,
      role: 'SECRETARIA',
    });
    expect(
      (
        await patch('/users/' + created.body.publicId, {
          nombres: 'Actualizada',
        })
      ).status,
    ).toBe(200);
    expect(
      (await patch('/users/' + created.body.publicId, { institutionId: b.id }))
        .status,
    ).toBe(403);
    expect(
      (await patch('/users/' + created.body.publicId, { role: 'PROFESOR' }))
        .status,
    ).toBe(403);
    expect(
      (
        await patch('/users/' + created.body.publicId + '/password', {
          newPassword,
        })
      ).status,
    ).toBe(200);
    expect((await remove('/users/' + created.body.publicId)).status).toBe(200);
    const actions = await prisma.auditLog.findMany({
      where: {
        userId: adminId,
        institutionId: a.id,
        tableName: 'User',
        recordId: created.body.publicId,
      },
      orderBy: { id: 'asc' },
    });
    expect(actions.map((row) => row.action)).toEqual([
      'CREATE',
      'UPDATE',
      'PASSWORD_RESET',
      'ARCHIVE',
    ]);
    const serialized = JSON.stringify(actions);
    expect(serialized).not.toContain(password);
    expect(serialized).not.toContain(newPassword);
    expect(serialized).not.toContain('created-secretary@test.edu');
  });

  it('restores only archived secretary in active school, invalidates all old credentials, returns no PII or secrets', async () => {
    const a = await school('a'),
      b = await school('b');
    const secretary = await account(a.id, 'secretary', 'SECRETARIA');
    const archivedStudent = await account(
      a.id,
      'archived-student',
      'ESTUDIANTE',
      true,
    );
    const suspendedSecretary = await account(
      b.id,
      'suspended-secretary',
      'SECRETARIA',
      true,
    );
    const oldToken = await token(secretary.email);
    await prisma.passwordResetToken.create({
      data: {
        userId: secretary.id,
        token: hashPasswordResetToken('synthetic-reset-before-restore'),
        expiresAt: new Date(Date.now() + 60000),
      },
    });
    await prisma.user.update({
      where: { id: secretary.id },
      data: { deletedAt: new Date() },
    });
    await prisma.institution.update({
      where: { id: b.id },
      data: { activa: false },
    });
    expect(
      (await patch('/admin/restore/users/' + archivedStudent.id)).status,
    ).toBe(404);
    expect(
      (await patch('/admin/restore/users/' + suspendedSecretary.id)).status,
    ).toBe(409);
    for (const r of [
      'student-groups',
      'academic-offerings',
      'subjects',
      'schedule-entries',
      'schedule-notes',
      'schedule-events',
      'study-materials',
      'recovery-requests',
      'notifications',
    ])
      expect((await patch('/admin/restore/' + r + '/1')).status).toBe(403);
    const accounts = await get('/institutions/' + a.publicId + '/secretarias');
    expect(accounts.status).toBe(200);
    expect(accounts.body.meta.total).toBe(1);
    expect(accounts.body.data[0]).toMatchObject({
      publicId: secretary.publicId,
      deletedAt: expect.any(String),
    });
    for (const field of ['id', 'codigo', 'password', 'institutionId'])
      expect(accounts.body.data[0]).not.toHaveProperty(field);
    expect(
      (await get('/institutions/' + a.publicId + '/secretarias?limit=101'))
        .status,
    ).toBe(400);
    const otherSchool = await get(
      '/institutions/' + b.publicId + '/secretarias',
    );
    expect(
      otherSchool.body.data.map((row: { publicId: string }) => row.publicId),
    ).toEqual([suspendedSecretary.publicId]);
    const restored = await patch(
      '/admin/restore/secretaries/' + secretary.publicId,
    );
    expect(restored.status).toBe(200);
    expect(restored.body).toEqual({
      publicId: secretary.publicId,
      institutionId: a.id,
      role: 'SECRETARIA',
      mustChangePassword: true,
      requiresPasswordReset: true,
    });
    const current = await prisma.user.findUniqueOrThrow({
      where: { id: secretary.id },
    });
    expect(current).toMatchObject({
      deletedAt: null,
      authVersion: secretary.authVersion + 1,
      mustChangePassword: true,
      institutionId: a.id,
    });
    expect(await bcrypt.compare(password, current.password)).toBe(false);
    expect(
      await prisma.authSession.count({
        where: { userId: secretary.id, revokedAt: null },
      }),
    ).toBe(0);
    expect(
      await prisma.passwordResetToken.count({
        where: { userId: secretary.id, usedAt: null },
      }),
    ).toBe(0);
    expect((await get('/users/me', oldToken)).status).toBe(401);
    expect((await login(secretary.email)).status).toBe(401);
    expect(
      (
        await patch('/users/' + secretary.publicId + '/password', {
          newPassword,
        })
      ).status,
    ).toBe(200);
    expect((await login(secretary.email, newPassword)).status).toBe(201);
    expect(
      await prisma.auditLog.findFirst({
        where: {
          userId: adminId,
          institutionId: a.id,
          tableName: 'User',
          recordId: secretary.publicId,
          action: 'RESTORE',
        },
      }),
    ).toMatchObject({
      newValues: { deletedAt: null, requiresPasswordReset: true },
    });
    expect(
      await prisma.user.findUnique({ where: { id: archivedStudent.id } }),
    ).toMatchObject({ deletedAt: archivedStudent.deletedAt });
    expect((await patch('/admin/restore/users/' + secretary.id)).status).toBe(
      404,
    );
  });

  it('restores legacy archived institution as suspended and never resurrects an old session', async () => {
    const a = await school('archive');
    const secretary = await account(a.id, 'legacy-secretary', 'SECRETARIA');
    const old = await token(secretary.email);
    await prisma.passwordResetToken.create({
      data: {
        userId: secretary.id,
        token: hashPasswordResetToken('synthetic-institution-reset'),
        expiresAt: new Date(Date.now() + 60000),
      },
    });
    // Simulate the legacy soft-delete state rather than deleting production rows.
    await prisma.institution.update({
      where: { id: a.id },
      data: { deletedAt: new Date() },
    });
    expect(
      (await patch('/admin/restore/institutions/' + a.id, {}, old)).status,
    ).toBeGreaterThanOrEqual(400);
    const restored = await patch('/admin/restore/institutions/' + a.id);
    expect(restored.status).toBe(200);
    expect(restored.body).toEqual({
      publicId: a.publicId,
      nombre: a.nombre,
      activa: false,
    });
    expect(
      await prisma.institution.findUnique({ where: { id: a.id } }),
    ).toMatchObject({
      deletedAt: null,
      activa: false,
      authVersion: a.authVersion + 1,
    });
    expect(
      await prisma.user.findUnique({ where: { id: secretary.id } }),
    ).toMatchObject({ institutionId: a.id, deletedAt: null });
    expect(
      await prisma.authSession.count({
        where: { userId: secretary.id, revokedAt: null },
      }),
    ).toBe(0);
    expect(
      await prisma.passwordResetToken.count({
        where: { userId: secretary.id, usedAt: null },
      }),
    ).toBe(0);
    expect((await login(secretary.email)).status).toBe(401);
    expect(
      (await patch('/institutions/' + a.publicId, { activa: true })).status,
    ).toBe(200);
    expect((await get('/users/me', old)).status).toBe(401);
    expect((await login(secretary.email)).status).toBe(201);
    expect(
      await prisma.auditLog.findFirst({
        where: {
          userId: adminId,
          institutionId: a.id,
          tableName: 'Institution',
          recordId: a.publicId,
          action: 'RESTORE',
        },
      }),
    ).toMatchObject({ newValues: { deletedAt: null, activa: false } });
    expect((await patch('/admin/restore/institutions/' + a.id)).status).toBe(
      404,
    );
  });

  it('rolls back secretariat restoration if the audit insert fails', async () => {
    const a = await school('rollback');
    const secretary = await account(
      a.id,
      'rollback-secretary',
      'SECRETARIA',
      true,
    );
    await prisma.$executeRaw`CREATE FUNCTION rec40_fail_restore_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='RESTORE' THEN RAISE EXCEPTION 'synthetic restore audit failure'; END IF; RETURN NEW; END $$`;
    try {
      await prisma.$executeRaw`CREATE TRIGGER rec40_fail_restore_audit BEFORE INSERT ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION rec40_fail_restore_audit()`;
      expect((await patch('/admin/restore/users/' + secretary.id)).status).toBe(
        500,
      );
      expect(
        await prisma.user.findUnique({ where: { id: secretary.id } }),
      ).toMatchObject({
        deletedAt: secretary.deletedAt,
        authVersion: secretary.authVersion,
        password: secretary.password,
      });
      expect(
        await prisma.auditLog.count({ where: { action: 'RESTORE' } }),
      ).toBe(0);
    } finally {
      await prisma.$executeRaw`DROP TRIGGER IF EXISTS rec40_fail_restore_audit ON "AuditLog"`;
      await prisma.$executeRaw`DROP FUNCTION rec40_fail_restore_audit()`;
    }
    expect((await patch('/admin/restore/users/' + secretary.id)).status).toBe(
      200,
    );
  });
  it('provisions only validated school and secretary accounts with audit, bounded password hashing and first-login change', async () => {
    const data = {
      institution: {
        nombre: 'Colegio nuevo sintético',
        slug: 'platform-provision',
      },
      secretarias: [
        {
          nombres: 'Primera',
          apellidos: 'Secretaria',
          email: 'FIRST@TEST.EDU',
          password,
        },
        {
          nombres: 'Segunda',
          apellidos: 'Secretaria',
          email: 'second@test.edu',
          password,
        },
      ],
    };
    const invalid = [
      { ...data, secretarias: [] },
      {
        ...data,
        secretarias: Array.from({ length: 11 }, (_, i) => ({
          ...data.secretarias[0],
          email: 'extra' + i + '@test.edu',
        })),
      },
      {
        ...data,
        secretarias: [
          data.secretarias[0],
          { ...data.secretarias[1], email: 'first@test.edu' },
        ],
      },
      {
        ...data,
        secretarias: [{ ...data.secretarias[0], password: '💡'.repeat(20) }],
      },
    ];
    for (const dto of invalid)
      expect((await post('/institutions/provision', dto)).status).toBe(400);
    expect(
      await prisma.institution.count({
        where: { slug: data.institution.slug },
      }),
    ).toBe(0);
    const created = await post('/institutions/provision', data);
    expect(created.status).toBe(201);
    expect(created.body.secretarias).toHaveLength(2);
    const inst = await prisma.institution.findUniqueOrThrow({
      where: { slug: data.institution.slug },
    });
    const staff = await prisma.user.findMany({
      where: { institutionId: inst.id },
      orderBy: { email: 'asc' },
    });
    expect(staff.map((u) => [u.email, u.role, u.mustChangePassword])).toEqual([
      ['first@test.edu', 'SECRETARIA', true],
      ['second@test.edu', 'SECRETARIA', true],
    ]);
    expect(await bcrypt.compare(password, staff[0].password)).toBe(true);
    for (const sec of created.body.secretarias as {
      password?: string;
      mustChangePassword?: boolean;
    }[]) {
      expect(sec).not.toHaveProperty('password');
      expect(sec.mustChangePassword).toBe(true);
    }
    const logs = await prisma.auditLog.findMany({
      where: { institutionId: inst.id, userId: adminId, action: 'CREATE' },
    });
    expect(logs.filter((l) => l.tableName === 'Institution')).toHaveLength(1);
    expect(logs.filter((l) => l.tableName === 'User')).toHaveLength(2);
    expect(JSON.stringify(logs)).not.toContain(password);
    expect(JSON.stringify(logs)).not.toContain('first@test.edu');
    const loginResult = await login('first@test.edu');
    expect(loginResult.status).toBe(201);
    expect(loginResult.body.user.mustChangePassword).toBe(true);
  });

  it('provisioning audit failure rolls back institution and all secretary accounts', async () => {
    const data = {
      institution: {
        nombre: 'Colegio rollback sintético',
        slug: 'platform-provision-rollback',
      },
      secretarias: [
        {
          nombres: 'Secretaria',
          apellidos: 'Sintética',
          email: 'rollback-provision@test.edu',
          password,
        },
      ],
    };
    await prisma.$executeRaw`CREATE FUNCTION rec40_fail_provision_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='CREATE' AND NEW."tableName"='User' THEN RAISE EXCEPTION 'synthetic provision audit failure'; END IF; RETURN NEW; END $$`;
    try {
      await prisma.$executeRaw`CREATE TRIGGER rec40_fail_provision_audit BEFORE INSERT ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION rec40_fail_provision_audit()`;
      expect((await post('/institutions/provision', data)).status).toBe(500);
      expect(
        await prisma.institution.count({
          where: { slug: data.institution.slug },
        }),
      ).toBe(0);
      expect(
        await prisma.user.count({
          where: { email: data.secretarias[0].email },
        }),
      ).toBe(0);
    } finally {
      await prisma.$executeRaw`DROP TRIGGER IF EXISTS rec40_fail_provision_audit ON "AuditLog"`;
      await prisma.$executeRaw`DROP FUNCTION IF EXISTS rec40_fail_provision_audit()`;
    }
    expect((await post('/institutions/provision', data)).status).toBe(201);
  });
  it('platform password reset rolls back credential changes and revocation on audit failure', async () => {
    const a = await school('audit-reset');
    const secretary = await account(
      a.id,
      'audit-reset-secretary',
      'SECRETARIA',
    );
    const prior = await token(secretary.email);
    await prisma.$executeRaw`CREATE FUNCTION rec40_fail_platform_reset_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='PASSWORD_RESET' THEN RAISE EXCEPTION 'synthetic platform reset audit failure'; END IF; RETURN NEW; END $$`;
    try {
      await prisma.$executeRaw`CREATE TRIGGER rec40_fail_platform_reset_audit BEFORE INSERT ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION rec40_fail_platform_reset_audit()`;
      expect(
        (
          await patch('/users/' + secretary.publicId + '/password', {
            newPassword,
          })
        ).status,
      ).toBe(500);
      expect(
        await prisma.user.findUnique({ where: { id: secretary.id } }),
      ).toMatchObject({
        password: secretary.password,
        authVersion: secretary.authVersion,
        mustChangePassword: false,
      });
      expect((await get('/users/me', prior)).status).toBe(200);
      expect(
        await prisma.auditLog.count({ where: { action: 'PASSWORD_RESET' } }),
      ).toBe(0);
    } finally {
      await prisma.$executeRaw`DROP TRIGGER IF EXISTS rec40_fail_platform_reset_audit ON "AuditLog"`;
      await prisma.$executeRaw`DROP FUNCTION IF EXISTS rec40_fail_platform_reset_audit()`;
    }
    expect(
      (
        await patch('/users/' + secretary.publicId + '/password', {
          newPassword,
        })
      ).status,
    ).toBe(200);
    expect((await get('/users/me', prior)).status).toBe(401);
  });
});
