import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';
import * as bcrypt from 'bcryptjs';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../../src/users/users.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import { UserRole } from '../../src/users/dto/user-role.enum';
import { hashPasswordResetToken } from '../../src/auth/password-reset-token.util';

const TEST_PASSWORD = 'Test1234!';
const HASHED_PASSWORD = bcrypt.hashSync(TEST_PASSWORD, 10);

interface TenantFixture {
  institution: { id: number };
  secretaria: { id: number; email: string };
  profesor: { id: number; email: string; publicId: string };
  estudiante: { id: number; email: string; publicId: string };
  secretariaToken: string;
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

  const secretariaToken = await loginUser(app, secretaria.email);
  const profesorToken = await loginUser(app, profesor.email);
  const estudianteToken = await loginUser(app, estudiante.email);

  return {
    institution,
    secretaria,
    profesor,
    estudiante,
    secretariaToken,
    profesorToken,
    estudianteToken,
  };
}

describe('Users integration', () => {
  let app: INestApplication<App> | undefined;
  let tenantA: TenantFixture;
  let tenantB: TenantFixture;
  let superAdmin: { id: number; email: string };
  let superAdminToken: string;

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

    superAdmin = await prisma.user.create({
      data: {
        nombres: 'Super',
        apellidos: 'Admin',
        email: `superadmin.${runId}@test.edu`,
        password: HASHED_PASSWORD,
        role: 'SUPER_ADMIN',
        institutionId: null,
      },
    });
    superAdminToken = await loginUser(app, superAdmin.email);
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('P0 identidad y credenciales', () => {
    const bearer = (token: string) => `Bearer ${token}`;
    const newPassword = 'NewSynthetic123!';
    async function loginPair(email: string) {
      const res = await request(app!.getHttpServer())
        .post('/auth/login')
        .send({ email, password: TEST_PASSWORD });
      expect(res.status).toBe(201);
      return res.body;
    }
    const me = (token: string) =>
      request(app!.getHttpServer())
        .get('/users/me')
        .set('Authorization', bearer(token));
    const refresh = (token: string) =>
      request(app!.getHttpServer())
        .post('/auth/refresh')
        .send({ refresh_token: token });
    const change = (publicId: string, access: string, body: object) =>
      request(app!.getHttpServer())
        .patch(`/users/${publicId}/password`)
        .set('Authorization', bearer(access))
        .send(body);

    it('P0 cambio de contraseña propia revoca access y refresh en todos los dispositivos', async () => {
      const first = await loginPair(tenantA.estudiante.email);
      const second = await loginPair(tenantA.estudiante.email);
      expect(
        (
          await change(tenantA.estudiante.publicId, first.access_token, {
            currentPassword: TEST_PASSWORD,
            newPassword,
          })
        ).status,
      ).toBe(200);
      for (const pair of [first, second]) {
        expect((await me(pair.access_token)).status).toBe(401);
        expect((await refresh(pair.refresh_token)).status).toBe(401);
      }
      expect((await me(tenantA.profesorToken)).status).toBe(200);
      expect(
        (
          await request(app!.getHttpServer())
            .post('/auth/login')
            .send({ email: tenantA.estudiante.email, password: newPassword })
        ).status,
      ).toBe(201);
    });

    it('P0 cambio de rol institucional invalida refresh y ningún administrador traslada estudiantes', async () => {
      const pair = await loginPair(tenantA.estudiante.email);
      const patch = (body: object, auth = tenantA.secretariaToken) =>
        request(app!.getHttpServer())
          .patch(`/users/${tenantA.estudiante.publicId}`)
          .set('Authorization', bearer(auth))
          .send(body);
      expect((await patch({ role: 'PROFESOR' })).status).toBe(200);
      expect((await refresh(pair.refresh_token)).status).toBe(401);
      expect(
        (
          await patch(
            { institutionId: tenantB.institution.id },
            superAdminToken,
          )
        ).status,
      ).toBe(403);
      expect(
        (await patch({ institutionId: tenantB.institution.id })).status,
      ).toBe(403);
      expect((await patch({ role: 'ESTUDIANTE' })).status).toBe(200);
      expect((await me(pair.access_token)).status).toBe(401);
      expect((await me(tenantB.estudianteToken)).status).toBe(200);
      expect(
        await prisma.user.findUnique({ where: { id: tenantA.estudiante.id } }),
      ).toMatchObject({
        institutionId: tenantA.institution.id,
        role: 'ESTUDIANTE',
      });
    });

    it('P0 epoch de usuario revoca JWT legacy e invalida enlaces de recuperación al cambiar email', async () => {
      const user = await prisma.user.findUniqueOrThrow({
        where: { id: tenantA.estudiante.id },
      });
      const jwt = app!.get(JwtService);
      const legacy = await jwt.signAsync(
        {
          sub: user.id,
          role: user.role,
          email: user.email,
          institutionId: user.institutionId,
        },
        { issuer: process.env.JWT_ISSUER, audience: process.env.JWT_AUDIENCE },
      );
      const checkLegacy = async () => {
        const previous = process.env.NODE_ENV;
        process.env.NODE_ENV = 'development';
        try {
          return await me(legacy);
        } finally {
          process.env.NODE_ENV = previous;
        }
      };
      expect((await checkLegacy()).status).toBe(200);
      const resetToken = 'synthetic-reset-identity-change';
      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          token: hashPasswordResetToken(resetToken),
          expiresAt: new Date(Date.now() + 60000),
        },
      });
      const patch = (body: object) =>
        request(app!.getHttpServer())
          .patch(`/users/${user.publicId}`)
          .set('Authorization', bearer(tenantA.secretariaToken))
          .send(body);
      expect((await patch({ email: 'updated-identity@test.edu' })).status).toBe(
        200,
      );
      expect((await patch({ email: user.email })).status).toBe(200);
      expect((await checkLegacy()).status).toBe(401);
      const after = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(after.authVersion).toBe(user.authVersion + 2);
      expect(
        (
          await request(app!.getHttpServer())
            .post('/auth/reset-password')
            .send({
              token: resetToken,
              password: newPassword,
              confirmPassword: newPassword,
            })
        ).status,
      ).toBe(400);
    });

    it('P0 restablecimiento administrativo revoca sesiones y exige contraseña temporal nueva', async () => {
      const pair = await loginPair(tenantA.estudiante.email);
      expect(
        (
          await change(tenantA.estudiante.publicId, tenantA.secretariaToken, {
            newPassword,
          })
        ).status,
      ).toBe(200);
      expect((await me(pair.access_token)).status).toBe(401);
      expect((await refresh(pair.refresh_token)).status).toBe(401);
      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: tenantA.estudiante.id },
      });
      expect(updated.mustChangePassword).toBe(true);
      const login = await request(app!.getHttpServer())
        .post('/auth/login')
        .send({ email: updated.email, password: newPassword });
      expect(login.status).toBe(201);
      expect(login.body.user.mustChangePassword).toBe(true);
    });

    it('P0 falla de revocación revierte la identidad y contraseña', async () => {
      const first = await loginPair(tenantA.estudiante.email);
      await prisma.$executeRaw`CREATE FUNCTION qa_user_revoke_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic user revocation failure'; END; $$`;
      try {
        await prisma.$executeRaw`CREATE TRIGGER qa_user_revoke_fail BEFORE UPDATE ON "AuthSession" FOR EACH ROW EXECUTE FUNCTION qa_user_revoke_fail()`;
        const result = await change(
          tenantA.estudiante.publicId,
          first.access_token,
          { currentPassword: TEST_PASSWORD, newPassword },
        );
        expect(result.status).toBeGreaterThanOrEqual(400);
        const current = await prisma.user.findUniqueOrThrow({
          where: { id: tenantA.estudiante.id },
        });
        expect(await bcrypt.compare(TEST_PASSWORD, current.password)).toBe(
          true,
        );
        expect(current.authVersion).toBe(0);
        expect((await me(first.access_token)).status).toBe(200);
      } finally {
        await prisma.$executeRaw`DROP TRIGGER IF EXISTS qa_user_revoke_fail ON "AuthSession"`;
        await prisma.$executeRaw`DROP FUNCTION IF EXISTS qa_user_revoke_fail()`;
      }
    });

    it('P0 administrador tampoco puede cambiar su propia contraseña sin verificar la actual', async () => {
      const target = await prisma.user.findUniqueOrThrow({
        where: { id: superAdmin.id },
      });
      expect(
        (await change(target.publicId, superAdminToken, { newPassword }))
          .status,
      ).toBe(403);
      expect(
        (
          await change(target.publicId, superAdminToken, {
            currentPassword: 'wrong',
            newPassword,
          })
        ).status,
      ).toBe(400);
      expect((await me(superAdminToken)).status).toBe(200);
    });

    it('P0 perfil propio permite nombres pero nunca rol/colegio/password ni correo sin verificación', async () => {
      const patch = (data: object) =>
        request(app!.getHttpServer())
          .patch('/users/me')
          .set('Authorization', bearer(tenantA.estudianteToken))
          .send(data);
      expect((await patch({ nombres: 'Nombre actualizado' })).status).toBe(200);
      const unchanged = await patch({ nombres: null, apellidos: null });
      expect(unchanged.status).toBe(200);
      expect(unchanged.body.nombres).toBe('Nombre actualizado');
      const adminNoop = await request(app!.getHttpServer())
        .patch(`/users/${tenantA.estudiante.publicId}`)
        .set('Authorization', bearer(tenantA.secretariaToken))
        .send({ email: null });
      expect(adminNoop.status).toBe(200);
      expect(adminNoop.body.email).toBe(tenantA.estudiante.email);
      for (const payload of [
        { role: 'SECRETARIA' },
        { institutionId: tenantB.institution.id },
        { password: newPassword },
        { email: 'replacement@test.edu' },
      ]) {
        expect([400, 403]).toContain((await patch(payload)).status);
      }
      expect((await me(tenantA.estudianteToken)).status).toBe(200);
      expect(
        (
          await prisma.user.findUniqueOrThrow({
            where: { id: tenantA.estudiante.id },
          })
        ).role,
      ).toBe('ESTUDIANTE');
    });

    it('P0 change password concurrente con transferencia no resetea usuario de otro colegio', async () => {
      let pending: PromiseLike<{ status: number }> | undefined;
      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: tenantA.estudiante.id },
          data: { institutionId: tenantB.institution.id },
        });
        pending = change(tenantA.estudiante.publicId, tenantA.secretariaToken, {
          newPassword,
        }).then((r) => r);
        // Force the old precheck to read the still-committed tenant while the
        // actual target row is locked and about to change school.
        await new Promise((resolve) => setTimeout(resolve, 700));
      });
      expect([400, 403]).toContain((await pending!).status);
      const target = await prisma.user.findUniqueOrThrow({
        where: { id: tenantA.estudiante.id },
      });
      expect(await bcrypt.compare(TEST_PASSWORD, target.password)).toBe(true);
    });
  });

  describe('P0 capacidad por colegio', () => {
    const payload = (i: number) => ({
      nombres: 'Estudiante',
      apellidos: 'Cuota',
      email: `quota-${i}@test.edu`,
      password: TEST_PASSWORD,
      role: 'ESTUDIANTE',
    });
    const count = (institutionId: number) =>
      prisma.user.count({
        where: { institutionId, role: { not: 'SECRETARIA' } },
      });
    const setLimit = (maxUsers: number) =>
      prisma.institution.update({
        where: { id: tenantA.institution.id },
        data: { maxUsers },
      });

    it('P0 cuota: solicitudes simultáneas individuales con un cupo disponible', async () => {
      await setLimit(3);
      const results = await Promise.all(
        Array.from({ length: 5 }, (_, i) =>
          request(app.getHttpServer())
            .post('/users')
            .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
            .send(payload(i)),
        ),
      );
      expect(results.map((r) => r.status).sort()).toEqual([
        201, 400, 400, 400, 400,
      ]);
      expect(await count(tenantA.institution.id)).toBe(3);
      expect(await count(tenantB.institution.id)).toBe(2);
    });

    it('P0 cuota: registro masivo respeta el límite y admite secretaría sin consumir cupo', async () => {
      await setLimit(3);
      const res = await request(app.getHttpServer())
        .post('/users/bulk')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send([payload(1), payload(2), { ...payload(3), role: 'SECRETARIA' }]);
      expect(res.status).toBe(201);
      expect(res.body.created).toBe(2);
      expect(res.body.failed).toBe(1);
      expect(res.body.results[1].error).toContain('Límite de usuarios');
      expect(await count(tenantA.institution.id)).toBe(3);
      expect(await count(tenantB.institution.id)).toBe(2);
    });

    it('P0 cuota: cambio de rol y traslado a colegio lleno no eluden el límite', async () => {
      await setLimit(2);
      const secretary = await prisma.user.findUniqueOrThrow({
        where: { id: tenantA.secretaria.id },
      });
      const roleChange = await request(app.getHttpServer())
        .patch(`/users/${secretary.publicId}`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ role: 'PROFESOR' });
      expect(roleChange.status).toBe(400);
      const transfer = await request(app.getHttpServer())
        .patch(`/users/${tenantB.profesor.publicId}`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({ institutionId: tenantA.institution.id });
      expect(transfer.status).toBe(403);
      expect(await count(tenantA.institution.id)).toBe(2);
      expect(await count(tenantB.institution.id)).toBe(2);
      expect(
        (await prisma.user.findUniqueOrThrow({ where: { id: secretary.id } }))
          .role,
      ).toBe('SECRETARIA');
      const edit = await request(app.getHttpServer())
        .patch(`/users/${tenantA.profesor.publicId}`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ nombres: 'Actualizado' });
      expect(edit.status).toBe(200);
    });

    it('P0 cuota: cambio de rol y alta simultáneos comparten un cupo', async () => {
      await setLimit(3);
      const secretary = await prisma.user.create({
        data: {
          institutionId: tenantA.institution.id,
          nombres: 'Otra',
          apellidos: 'Secretaria',
          email: 'another-secretary@test.edu',
          password: HASHED_PASSWORD,
          role: 'SECRETARIA',
        },
      });
      const results = await Promise.all([
        request(app.getHttpServer())
          .patch(`/users/${secretary.publicId}`)
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
          .send({ role: 'PROFESOR' }),
        request(app.getHttpServer())
          .post('/users')
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
          .send(payload(22)),
      ]);
      expect(
        results.filter((r) => r.status === 200 || r.status === 201),
      ).toHaveLength(1);
      expect(results.filter((r) => r.status === 400)).toHaveLength(1);
      expect(await count(tenantA.institution.id)).toBe(3);
      expect(await count(tenantB.institution.id)).toBe(2);
    });

    it('P0 cuota: un alta fallida no consume cupo y liberar un cupo permite otro registro', async () => {
      await setLimit(3);
      const duplicate = await request(app.getHttpServer())
        .post('/users')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ ...payload(1), email: tenantA.profesor.email });
      expect(duplicate.status).toBeGreaterThanOrEqual(400);
      expect(await count(tenantA.institution.id)).toBe(2);
      const created = await request(app.getHttpServer())
        .post('/users')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send(payload(2));
      expect(created.status).toBe(201);
      const freed = await request(app.getHttpServer())
        .patch(`/users/${created.body.publicId}`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ role: 'SECRETARIA' });
      expect(freed.status).toBe(200);
      const next = await request(app.getHttpServer())
        .post('/users')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send(payload(3));
      expect(next.status).toBe(201);
      expect(await count(tenantA.institution.id)).toBe(3);
    });

    it('P0 cuota: creación individual y masiva concurrentes comparten un cupo', async () => {
      await setLimit(3);
      const [single, bulk] = await Promise.all([
        request(app.getHttpServer())
          .post('/users')
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
          .send(payload(1)),
        request(app.getHttpServer())
          .post('/users/bulk')
          .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
          .send([payload(2), payload(3)]),
      ]);
      expect(bulk.status).toBe(201);
      expect([201, 400]).toContain(single.status);
      expect((single.status === 201 ? 1 : 0) + bulk.body.created).toBe(1);
      expect(await count(tenantA.institution.id)).toBe(3);
    });
  });

  describe('P0 alcance, integridad y baja administrativa', () => {
    async function academicFixture() {
      const institutionId = tenantA.institution.id;
      const grade = await prisma.grade.create({
        data: { institutionId, nombre: '10' },
      });
      const group = await prisma.group.create({
        data: { institutionId, gradeId: grade.id, nombre: '10A' },
      });
      const period = await prisma.academicPeriod.create({
        data: {
          institutionId,
          nombre: 'Actual',
          codigo: '2026',
          tipo: 'TERM',
          estado: 'ACTIVE',
          fechaInicio: new Date(Date.now() - 86400000),
          fechaFin: new Date(Date.now() + 86400000),
        },
      });
      const subject = await prisma.subject.create({
        data: { institutionId, nombre: 'Matemáticas' },
      });
      const enrollment = await prisma.studentGroup.create({
        data: {
          studentId: tenantA.estudiante.id,
          groupId: group.id,
          academicPeriodId: period.id,
        },
      });
      await prisma.teacherAssignment.create({
        data: {
          teacherId: tenantA.profesor.id,
          groupId: group.id,
          subjectId: subject.id,
        },
      });
      const recovery = await prisma.recoveryRequest.create({
        data: {
          studentId: tenantA.estudiante.id,
          teacherId: tenantA.profesor.id,
          groupId: group.id,
          subjectId: subject.id,
          reason: 'Historial sintético',
          status: 'COMPLETED',
          finalScore: 4,
        },
      });
      return { group, enrollment, recovery };
    }

    it('P0 user list rejects invalid paging and filters instead of 500 or silently broadening', async () => {
      for (const query of [
        '?page=abc',
        '?page=0',
        '?limit=-1',
        '?limit=101',
        '?role=INVALID',
        '?institutionId=abc',
      ]) {
        const res = await request(app!.getHttpServer())
          .get('/users' + query)
          .set('Authorization', 'Bearer ' + superAdminToken);
        expect(res.status).toBe(400);
      }
    });

    it('P0 search applies scope, role and literal terms before pagination, including original accounts beyond page one', async () => {
      await prisma.user.createMany({
        data: Array.from({ length: 25 }, (_, i) => ({
          institutionId: tenantA.institution.id,
          nombres: 'Relleno',
          apellidos: String(i),
          email: `relleno-${i}@test.edu`,
          password: HASHED_PASSWORD,
          role: 'ESTUDIANTE' as const,
        })),
      });
      const get = (query: string) =>
        request(app!.getHttpServer())
          .get('/users?' + query)
          .set('Authorization', 'Bearer ' + tenantA.secretariaToken);
      const first = await get('page=1&limit=20');
      expect(first.body.data).not.toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: tenantA.estudiante.id }),
        ]),
      );
      const search = await get('q=ALUMNO%20A&role=ESTUDIANTE&page=1&limit=20');
      expect(search.status).toBe(200);
      expect(search.body.meta.total).toBe(1);
      expect(search.body.data[0]).toMatchObject({
        id: tenantA.estudiante.id,
        mustChangePassword: false,
      });
      expect(
        (await get('q=' + encodeURIComponent(tenantB.estudiante.email))).body
          .meta.total,
      ).toBe(0);
      expect((await get('q=%25')).body.meta.total).toBe(0);
      expect((await get('q=Alumno&role=PROFESOR')).body.meta.total).toBe(0);
    });

    it('P0 SUPER_ADMIN stays global and ordinary accounts require a school', async () => {
      const auth = 'Bearer ' + superAdminToken;
      const user = {
        nombres: 'Registro',
        apellidos: 'Inválido',
        email: 'invalid-role@test.edu',
        password: TEST_PASSWORD,
      };
      for (const payload of [
        { ...user, role: 'SUPER_ADMIN', institutionId: tenantA.institution.id },
        { ...user, role: 'ESTUDIANTE' },
      ]) {
        expect(
          (
            await request(app!.getHttpServer())
              .post('/users')
              .set('Authorization', auth)
              .send(payload)
          ).status,
        ).toBe(403);
      }
      expect(
        (
          await request(app!.getHttpServer())
            .patch('/users/' + tenantA.estudiante.publicId)
            .set('Authorization', auth)
            .send({ role: 'SUPER_ADMIN' })
        ).status,
      ).toBe(403);
      expect(
        (
          await request(app!.getHttpServer())
            .post('/users')
            .set('Authorization', auth)
            .send({ ...user, role: 'SECRETARIA' })
        ).status,
      ).toBe(400);
    });

    it('bulk preflight checks exact school emails beyond page 20, including archived, without exposing foreign accounts', async () => {
      const old = await prisma.user.create({
        data: {
          institutionId: tenantA.institution.id,
          nombres: 'Antiguo',
          apellidos: 'Usuario',
          email: 'archived-import@test.edu',
          role: 'ESTUDIANTE',
          password: HASHED_PASSWORD,
          deletedAt: new Date(),
        },
      });
      await prisma.user.createMany({
        data: Array.from({ length: 25 }, (_, i) => ({
          institutionId: tenantA.institution.id,
          nombres: 'Alumno',
          apellidos: String(i),
          email: `preflight-${i}@test.edu`,
          role: 'ESTUDIANTE' as const,
          password: HASHED_PASSWORD,
        })),
      });
      const before = await prisma.user.count();
      const check = (token: string, emails: unknown[]) =>
        request(app!.getHttpServer())
          .post('/users/bulk/preflight')
          .set('Authorization', 'Bearer ' + token)
          .send({ emails });
      const result = await check(tenantA.secretariaToken, [
        tenantA.profesor.email.toUpperCase(),
        old.email,
        tenantB.profesor.email,
        'preflight-0@test.edu',
        'preflight-24@test.edu',
        'missing@test.edu',
        tenantA.profesor.email,
      ]);
      expect(result.status).toBe(200);
      expect(result.body).toEqual({
        existingEmails: expect.arrayContaining([
          tenantA.profesor.email,
          old.email,
          'preflight-0@test.edu',
          'preflight-24@test.edu',
        ]),
      });
      expect(result.body.existingEmails).toHaveLength(4);
      expect(
        (await check(tenantA.profesorToken, [tenantA.profesor.email])).status,
      ).toBe(403);
      expect(
        (await check(tenantA.estudianteToken, [tenantA.profesor.email])).status,
      ).toBe(403);
      expect(
        (await check(superAdminToken, [tenantA.profesor.email])).status,
      ).toBe(403);
      expect(
        (await check(tenantA.secretariaToken, Array(201).fill('a@test.edu')))
          .status,
      ).toBe(400);
      expect((await check(tenantA.secretariaToken, [123])).status).toBe(400);
      expect((await check(tenantA.secretariaToken, [])).status).toBe(400);
      expect(await prisma.user.count()).toBe(before);
    });

    it('P0 bulk validates every row and retains useful partial success without raw Prisma errors', async () => {
      const valid = {
        nombres: 'Nuevo',
        apellidos: 'Alumno',
        email: 'nuevo@test.edu',
        role: 'ESTUDIANTE',
        password: TEST_PASSWORD,
      };
      const rows = [
        valid,
        { ...valid, email: 'wrong' },
        { ...valid, email: 'rol@test.edu', role: 'INVALID' },
        { ...valid, email: 'extra@test.edu', authVersion: 100 },
        null,
        { ...valid, email: tenantA.profesor.email },
      ];
      const res = await request(app!.getHttpServer())
        .post('/users/bulk')
        .set('Authorization', 'Bearer ' + tenantA.secretariaToken)
        .send(rows);
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ created: 1, failed: 5 });
      expect(
        res.body.results.map((row: { index: number }) => row.index),
      ).toEqual([0, 1, 2, 3, 4, 5]);
      expect(JSON.stringify(res.body.results[5])).not.toMatch(
        /Prisma|Invalid.*invocation|node_modules|Unique constraint/i,
      );
      expect(
        await prisma.user.count({
          where: { institutionId: tenantA.institution.id },
        }),
      ).toBe(4);
    });

    it('P0 school transfer with linked history and role change with active assignment are rejected without losing records', async () => {
      const f = await academicFixture();
      const patch = (
        id: string,
        body: object,
        token = tenantA.secretariaToken,
      ) =>
        request(app!.getHttpServer())
          .patch('/users/' + id)
          .set('Authorization', 'Bearer ' + token)
          .send(body);
      expect(
        (
          await patch(
            tenantA.estudiante.publicId,
            {
              institutionId: tenantB.institution.id,
            },
            superAdminToken,
          )
        ).status,
      ).toBe(403);
      expect(
        (await patch(tenantA.profesor.publicId, { role: 'ESTUDIANTE' })).status,
      ).toBe(409);
      expect(
        (
          await prisma.user.findUniqueOrThrow({
            where: { id: tenantA.estudiante.id },
          })
        ).institutionId,
      ).toBe(tenantA.institution.id);
      expect(
        await prisma.recoveryRequest.count({ where: { id: f.recovery.id } }),
      ).toBe(1);
      expect(
        (
          await patch(tenantA.estudiante.publicId, {
            nombres: 'Nombre corregido',
          })
        ).status,
      ).toBe(200);
    });

    it('P0 removing a student preserves academic history, revokes access, omits roster and frees quota', async () => {
      const f = await academicFixture();
      await prisma.institution.update({
        where: { id: tenantA.institution.id },
        data: { maxUsers: 2 },
      });
      const auth = 'Bearer ' + tenantA.secretariaToken;
      const res = await request(app!.getHttpServer())
        .delete('/users/' + tenantA.estudiante.publicId)
        .set('Authorization', auth);
      expect(res.status).toBe(200);
      const archived = await prisma.user.findUnique({
        where: { id: tenantA.estudiante.id },
      });
      expect(archived?.deletedAt).toBeInstanceOf(Date);
      expect(
        await prisma.recoveryRequest.count({ where: { id: f.recovery.id } }),
      ).toBe(1);
      expect(
        await prisma.studentGroup.findUnique({
          where: { id: f.enrollment.id },
        }),
      ).toMatchObject({ status: 'WITHDRAWN' });
      expect(
        (
          await request(app!.getHttpServer())
            .get('/users/me')
            .set('Authorization', 'Bearer ' + tenantA.estudianteToken)
        ).status,
      ).toBe(401);
      const roster = await request(app!.getHttpServer())
        .get('/academic/groups/' + f.group.id + '/students')
        .set('Authorization', auth);
      expect(roster.status).toBe(200);
      expect(roster.body).not.toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: tenantA.estudiante.id }),
        ]),
      );
      const add = await request(app!.getHttpServer())
        .post('/users')
        .set('Authorization', auth)
        .send({
          nombres: 'Nuevo',
          apellidos: 'Alumno',
          email: 'nuevo-cupo@test.edu',
          password: TEST_PASSWORD,
          role: 'ESTUDIANTE',
        });
      expect(add.status).toBe(201);
      const schools = await request(app!.getHttpServer())
        .get('/institutions')
        .set('Authorization', 'Bearer ' + superAdminToken);
      expect(schools.status).toBe(200);
      const school = await prisma.institution.findUniqueOrThrow({
        where: { id: tenantA.institution.id },
      });
      expect(schools.body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ publicId: school.publicId, usersCount: 2 }),
        ]),
      );
      await expect(
        app!.get(UsersService).savePushToken(
          {
            userId: tenantA.estudiante.id,
            role: UserRole.ESTUDIANTE,
            institutionId: tenantA.institution.id,
          },
          'synthetic-after-baja',
          'android',
        ),
      ).rejects.toThrow();
      expect(
        await prisma.pushToken.count({
          where: { userId: tenantA.estudiante.id },
        }),
      ).toBe(0);
    });

    it('P0 roster cannot expose historical cross-school or inactive student records', async () => {
      const f = await academicFixture();
      // Reproduce legacy inconsistent data from an earlier administrative transfer.
      await prisma.user.update({
        where: { id: tenantA.estudiante.id },
        data: { institutionId: tenantB.institution.id },
      });
      const res = await request(app!.getHttpServer())
        .get('/academic/groups/' + f.group.id + '/students')
        .set('Authorization', 'Bearer ' + tenantA.secretariaToken);
      expect(res.status).toBe(200);
      expect(res.body).not.toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: tenantA.estudiante.id }),
        ]),
      );
    });

    it('P0 profile reads use a single scoped query, even if transfer races the projection', async () => {
      const db = app!.get(PrismaService);
      const service = app!.get(UsersService);
      const actor = {
        userId: tenantA.secretaria.id,
        role: UserRole.SECRETARIA,
        institutionId: tenantA.institution.id,
      };
      const originalUnique = db.user.findUnique.bind(db.user);
      const originalFirst = db.user.findFirst.bind(db.user);
      const moveBeforeProjection = async (args: {
        select?: { email?: boolean };
      }) => {
        if (args.select?.email)
          await prisma.user.update({
            where: { id: tenantA.profesor.id },
            data: { institutionId: tenantB.institution.id },
          });
      };
      const unique = jest
        .spyOn(db.user, 'findUnique')
        .mockImplementation((async (
          args: Parameters<typeof originalUnique>[0],
        ) => {
          await moveBeforeProjection(args);
          return originalUnique(args);
        }) as typeof db.user.findUnique);
      const first = jest.spyOn(db.user, 'findFirst').mockImplementation((async (
        args: NonNullable<Parameters<typeof originalFirst>[0]>,
      ) => {
        await moveBeforeProjection(args);
        return originalFirst(args);
      }) as typeof db.user.findFirst);
      try {
        await expect(
          service.findOneByPublicId(actor, tenantA.profesor.publicId),
        ).rejects.toThrow();
        expect(unique.mock.calls.length + first.mock.calls.length).toBe(1);
      } finally {
        unique.mockRestore();
        first.mockRestore();
      }
    });

    it('P0 in-flight account creation cannot commit after school suspension/reopening', async () => {
      const service = app!.get(UsersService);
      const actor = {
        userId: tenantA.secretaria.id,
        role: UserRole.SECRETARIA,
        institutionId: tenantA.institution.id,
        institutionAuthVersion: 0,
        userAuthVersion: 0,
      };
      await prisma.institution.update({
        where: { id: tenantA.institution.id },
        data: { activa: true, authVersion: { increment: 1 } },
      });
      await expect(
        service.create(actor, {
          nombres: 'No',
          apellidos: 'Válido',
          email: 'stale@test.edu',
          role: UserRole.ESTUDIANTE,
          password: TEST_PASSWORD,
        }),
      ).rejects.toThrow();
      expect(
        await prisma.user.count({ where: { email: 'stale@test.edu' } }),
      ).toBe(0);
    });
  });

  // ─── GET /users/me ───────────────────────────────────────────────────────

  describe('GET /users/me', () => {
    it('PROFESOR obtiene su propio perfil → 200 con sus datos', async () => {
      const res = await request(app.getHttpServer())
        .get('/users/me')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.id).toBe(tenantA.profesor.id);
      expect(res.body.email).toBe(tenantA.profesor.email);
      expect(res.body.role).toBe('PROFESOR');
      expect(res.body.institutionId).toBe(tenantA.institution.id);
      expect(res.body).not.toHaveProperty('password');
    });

    it('ESTUDIANTE obtiene su propio perfil → 200 con sus datos', async () => {
      const res = await request(app.getHttpServer())
        .get('/users/me')
        .set('Authorization', `Bearer ${tenantA.estudianteToken}`);

      expect(res.status).toBe(200);
      expect(res.body.id).toBe(tenantA.estudiante.id);
      expect(res.body.email).toBe(tenantA.estudiante.email);
      expect(res.body.role).toBe('ESTUDIANTE');
      expect(res.body.institutionId).toBe(tenantA.institution.id);
      expect(res.body).not.toHaveProperty('password');
    });

    it('Sin token → 401', async () => {
      const res = await request(app.getHttpServer()).get('/users/me');

      expect(res.status).toBe(401);
    });
  });

  // ─── GET /users (listar) ────────────────────────────────────────────────

  describe('GET /users (listar)', () => {
    it('SECRETARIA puede listar usuarios de su institución → 200', async () => {
      const res = await request(app.getHttpServer())
        .get('/users')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(res.body.data.length).toBeGreaterThanOrEqual(3); // secretaria + profesor + estudiante
      // Todos pertenecen a la institución A
      for (const user of res.body.data) {
        expect(user.institutionId).toBe(tenantA.institution.id);
      }
    });

    it('SECRETARIA no ve usuarios de otra institución → solo ve los suyos', async () => {
      const res = await request(app.getHttpServer())
        .get('/users')
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`);

      expect(res.status).toBe(200);
      const emails = (res.body.data as { email: string }[]).map((u) => u.email);
      // No debe contener usuarios de tenant B
      expect(emails).not.toContain(tenantB.profesor.email);
      expect(emails).not.toContain(tenantB.estudiante.email);
      expect(emails).not.toContain(tenantB.secretaria.email);
    });

    it('PROFESOR no puede listar usuarios → 403', async () => {
      const res = await request(app.getHttpServer())
        .get('/users')
        .set('Authorization', `Bearer ${tenantA.profesorToken}`);

      expect(res.status).toBe(403);
    });

    it('Sin token → 401', async () => {
      const res = await request(app.getHttpServer()).get('/users');

      expect(res.status).toBe(401);
    });
  });

  // ─── PATCH /users/:id (actualizar) ──────────────────────────────────────

  describe('PATCH /users/:id (actualizar)', () => {
    it('SECRETARIA puede actualizar usuario de su institución → 200', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/users/${tenantA.profesor.publicId}`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ nombres: 'NuevoNombre' });

      expect(res.status).toBe(200);
      expect(res.body.nombres).toBe('NuevoNombre');
      expect(res.body.id).toBe(tenantA.profesor.id);
    });

    it('SECRETARIA no puede actualizar usuario de otra institución → 400', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/users/${tenantB.profesor.publicId}`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ nombres: 'Intruso' });

      // assertTenantVisibility lanza BadRequestException
      expect(res.status).toBe(400);
    });

    it('Campos inválidos → 400', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/users/${tenantA.profesor.publicId}`)
        .set('Authorization', `Bearer ${tenantA.secretariaToken}`)
        .send({ email: 'no-es-un-email' });

      expect(res.status).toBe(400);
    });
  });

  // ─── Roles y permisos ───────────────────────────────────────────────────

  describe('Roles y permisos', () => {
    it('SUPER_ADMIN solo lista Secretaría de un colegio explícito, sin códigos ni contraseñas', async () => {
      const list = (query: object) =>
        request(app.getHttpServer())
          .get('/users')
          .query(query)
          .set('Authorization', `Bearer ${superAdminToken}`);
      expect((await list({})).status).toBe(403);
      for (const tenant of [tenantA, tenantB]) {
        const res = await list({ institutionId: tenant.institution.id });
        expect(res.status).toBe(200);
        expect(res.body.data).toHaveLength(1);
        expect(res.body.data[0]).toMatchObject({
          id: tenant.secretaria.id,
          role: 'SECRETARIA',
          institutionId: tenant.institution.id,
        });
        expect(res.body.data[0]).not.toHaveProperty('codigo');
        expect(res.body.data[0]).not.toHaveProperty('password');
        expect(
          (
            await list({
              institutionId: tenant.institution.id,
              role: 'ESTUDIANTE',
            })
          ).status,
        ).toBe(403);
      }
    });

    it('ESTUDIANTE no puede actualizar usuarios via PATCH /users/:id → 403', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/users/${tenantA.estudiante.publicId}`)
        .set('Authorization', `Bearer ${tenantA.estudianteToken}`)
        .send({ nombres: 'Cambio no permitido' });

      expect(res.status).toBe(403);
    });

    it('ESTUDIANTE no puede listar usuarios → 403', async () => {
      const res = await request(app.getHttpServer())
        .get('/users')
        .set('Authorization', `Bearer ${tenantA.estudianteToken}`);

      expect(res.status).toBe(403);
    });

    it('SUPER_ADMIN edita únicamente Secretaría sin cambiar colegio ni rol', async () => {
      const patch = (id: string, data: object) =>
        request(app.getHttpServer())
          .patch('/users/' + id)
          .set('Authorization', `Bearer ${superAdminToken}`)
          .send(data);
      expect(
        (await patch(tenantB.profesor.publicId, { nombres: 'No permitido' }))
          .status,
      ).toBe(403);
      const secretary = await prisma.user.findUniqueOrThrow({
        where: { id: tenantB.secretaria.id },
      });
      expect(
        (
          await patch(secretary.publicId, {
            institutionId: tenantA.institution.id,
          })
        ).status,
      ).toBe(403);
      expect(
        (await patch(secretary.publicId, { role: 'PROFESOR' })).status,
      ).toBe(403);
      const res = await patch(secretary.publicId, {
        nombres: 'EditadoPorAdmin',
      });
      expect(res.status).toBe(200);
      expect(res.body.nombres).toBe('EditadoPorAdmin');
      expect(res.body).not.toHaveProperty('codigo');
    });
  });
});
