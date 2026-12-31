import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';
import * as bcrypt from 'bcryptjs';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
import { hashRefreshToken } from '../../src/auth/refresh-token-hash.util';
import { hashPasswordResetToken } from '../../src/auth/password-reset-token.util';

const TEST_PASSWORD = 'Test1234!';
const HASHED_PASSWORD = bcrypt.hashSync(TEST_PASSWORD, 10);

async function createAuthTestData() {
  const runId = Date.now();

  const institution = await prisma.institution.create({
    data: {
      nombre: `Colegio Auth ${runId}`,
      slug: `colegio-auth-${runId}`,
    },
  });

  const user = await prisma.user.create({
    data: {
      institutionId: institution.id,
      nombres: 'Docente',
      apellidos: 'Auth',
      email: `docente.auth.${runId}@test.edu`,
      password: HASHED_PASSWORD,
      role: 'PROFESOR',
    },
  });

  return { institution, user };
}

describe('Auth integration', () => {
  let app: INestApplication<App> | undefined;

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

  afterAll(async () => {
    await app?.close();
  });

  describe('P0 revocación y suspensión', () => {
    async function login(email: string) {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email, password: TEST_PASSWORD });
      expect(res.status).toBe(201);
      return res.body;
    }

    async function platform() {
      const admin = await prisma.user.create({
        data: {
          nombres: 'Super',
          apellidos: 'Admin',
          email: 'platform-auth@test.edu',
          password: HASHED_PASSWORD,
          role: 'SUPER_ADMIN',
        },
      });
      return (await login(admin.email)).access_token;
    }

    const activeSessions = (userId: number) =>
      prisma.authSession.count({ where: { userId, revokedAt: null } });

    // Exercise the real production JWT validation against synthetic data.
    async function me(token: string, cookie = false) {
      const previous = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';
      try {
        const req = request(app!.getHttpServer()).get('/users/me');
        return await (cookie
          ? req.set('Cookie', `rec_token=${token}`)
          : req.set('Authorization', `Bearer ${token}`));
      } finally {
        process.env.NODE_ENV = previous;
      }
    }

    it('P0 access: reactivation never restores old bearer or cookie JWTs', async () => {
      const { user, institution } = await createAuthTestData();
      const other = await prisma.institution.create({
        data: { nombre: 'Otro', slug: 'other-access-school' },
      });
      const otherUser = await prisma.user.create({
        data: {
          institutionId: other.id,
          nombres: 'Otro',
          apellidos: 'Docente',
          email: 'other-access@test.edu',
          password: HASHED_PASSWORD,
          role: 'PROFESOR',
        },
      });
      const old = await login(user.email);
      const unaffected = await login(otherUser.email);
      const adminToken = await platform();
      const url = `/institutions/${institution.publicId}`;
      const patch = (data: object) =>
        request(app!.getHttpServer())
          .patch(url)
          .set('Authorization', `Bearer ${adminToken}`)
          .send(data);
      expect((await me(old.access_token)).status).toBe(200);
      expect((await me(old.access_token, true)).status).toBe(200);
      expect(
        (await patch({ nombre: 'Nuevo nombre', maxUsers: 500 })).status,
      ).toBe(200);
      expect((await me(old.access_token)).status).toBe(200);
      expect((await patch({ activa: false })).status).toBe(200);
      expect((await me(old.access_token)).status).toBe(401);
      expect((await patch({ activa: true })).status).toBe(200);
      expect((await me(old.access_token)).status).toBe(401);
      expect((await me(old.access_token, true)).status).toBe(401);
      expect((await me(unaffected.access_token)).status).toBe(200);
      expect(
        (
          await request(app!.getHttpServer())
            .get('/institutions')
            .set('Authorization', `Bearer ${adminToken}`)
        ).status,
      ).toBe(200);
      const fresh = await login(user.email);
      expect((await me(fresh.access_token)).status).toBe(200);
      expect((await me(fresh.access_token, true)).status).toBe(200);
    });

    it('P0 access: old tenant JWT cannot authorize a detached user', async () => {
      const { user } = await createAuthTestData();
      const old = await login(user.email);
      expect((await me(old.access_token)).status).toBe(200);
      await prisma.user.update({
        where: { id: user.id },
        data: { institutionId: null },
      });
      expect((await me(old.access_token)).status).toBe(401);
    });

    it('P0 identity: linked platform and detached teacher cannot login or refresh legacy sessions', async () => {
      const { user, institution } = await createAuthTestData();
      const platformAdmin = await prisma.user.create({
        data: {
          nombres: 'Super',
          apellidos: 'Admin',
          email: 'invalid-scope-platform@test.edu',
          password: HASHED_PASSWORD,
          role: 'SUPER_ADMIN',
        },
      });
      const platformTokens = await login(platformAdmin.email);
      const teacherTokens = await login(user.email);
      // Model pre-existing inconsistent rows without changing production data.
      await prisma.user.update({
        where: { id: platformAdmin.id },
        data: { institutionId: institution.id },
      });
      await prisma.user.update({
        where: { id: user.id },
        data: { institutionId: null },
      });
      const jwt = app!.get(JwtService);
      for (const [account, scope, tokens] of [
        [platformAdmin, institution.id, platformTokens],
        [user, null, teacherTokens],
      ] as const) {
        const initialCount = await prisma.authSession.count({
          where: { userId: account.id },
        });
        expect(
          (
            await request(app!.getHttpServer()).post('/auth/login').send({
              email: account.email,
              password: TEST_PASSWORD,
            })
          ).status,
        ).toBe(401);
        expect(
          (
            await request(app!.getHttpServer()).post('/auth/refresh').send({
              refresh_token: tokens.refresh_token,
            })
          ).status,
        ).toBe(401);
        // Previously issued JWTs matching the inconsistent database row
        // must fail before the route guard, with or without a live family.
        const session = await prisma.authSession.findFirstOrThrow({
          where: { userId: account.id, revokedAt: null },
        });
        expect(session.familyId).not.toBeNull();
        for (const familyId of [undefined, session.familyId!]) {
          const historical = await jwt.signAsync(
            {
              sub: account.id,
              role: account.role,
              email: account.email,
              institutionId: scope,
              userAuthVersion: account.authVersion,
              institutionAuthVersion: scope
                ? institution.authVersion
                : undefined,
              sessionFamilyId: familyId,
            },
            {
              issuer: process.env.JWT_ISSUER,
              audience: process.env.JWT_AUDIENCE,
            },
          );
          expect((await me(historical)).status).toBe(401);
          expect((await me(historical, true)).status).toBe(401);
        }
        expect(
          await prisma.authSession.count({ where: { userId: account.id } }),
        ).toBe(initialCount);
      }
      const valid = await createAuthTestData();
      expect(
        (await me((await login(valid.user.email)).access_token)).status,
      ).toBe(200);
    });

    it('P0 access: legacy JWT without version works only before first suspension', async () => {
      const { user, institution } = await createAuthTestData();
      const jwt = app!.get(JwtService);
      const legacy = await jwt.signAsync(
        {
          sub: user.id,
          role: user.role,
          email: user.email,
          institutionId: institution.id,
        },
        { issuer: process.env.JWT_ISSUER, audience: process.env.JWT_AUDIENCE },
      );
      const adminToken = await platform();
      const patch = (activa: boolean) =>
        request(app!.getHttpServer())
          .patch(`/institutions/${institution.publicId}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ activa });
      expect((await me(legacy)).status).toBe(200);
      expect((await patch(false)).status).toBe(200);
      expect((await patch(true)).status).toBe(200);
      expect((await me(legacy)).status).toBe(401);
    });

    it('P0 sesión: refresh simultáneo solo puede crear un sucesor', async () => {
      const { user } = await createAuthTestData();
      const tokens = await login(user.email);
      const responses = await Promise.all(
        Array.from({ length: 4 }, () =>
          request(app.getHttpServer())
            .post('/auth/refresh')
            .send({ refresh_token: tokens.refresh_token }),
        ),
      );
      expect(responses.map((r) => r.status).sort()).toEqual([
        201, 401, 401, 401,
      ]);
      expect(await activeSessions(user.id)).toBe(1);
      const sessions = await prisma.authSession.findMany({
        where: { userId: user.id },
      });
      expect(sessions).toHaveLength(2);
      expect(sessions.find((s) => s.revokedAt !== null)?.replacedById).toBe(
        sessions.find((s) => s.revokedAt === null)?.id,
      );
    });

    it('P0 access: logout rechaza inmediatamente access JWT anterior y renovado sin cerrar otro dispositivo', async () => {
      const { user } = await createAuthTestData();
      const first = await login(user.email);
      const other = await login(user.email);
      const rotate = await request(app!.getHttpServer())
        .post('/auth/refresh')
        .send({ refresh_token: first.refresh_token });
      expect(rotate.status).toBe(201);
      const jwt = app!.get(JwtService);
      const family = (token: string) =>
        jwt.decode<{ sessionFamilyId?: string }>(token).sessionFamilyId;
      expect(family(first.access_token)).toMatch(/^[0-9a-f-]{36}$/);
      expect(family(first.refresh_token)).toBe(family(first.access_token));
      expect(family(rotate.body.access_token)).toBe(family(first.access_token));
      expect(family(rotate.body.refresh_token)).toBe(
        family(first.access_token),
      );
      expect(family(other.access_token)).not.toBe(family(first.access_token));
      expect((await me(first.access_token)).status).toBe(200);
      expect((await me(rotate.body.access_token, true)).status).toBe(200);
      expect((await me(other.access_token)).status).toBe(200);
      const close = await request(app!.getHttpServer())
        .post('/auth/logout')
        .send({ refresh_token: first.refresh_token });
      expect(close.status).toBe(201);
      expect((await me(first.access_token)).status).toBe(401);
      expect((await me(rotate.body.access_token, true)).status).toBe(401);
      expect((await me(other.access_token)).status).toBe(200);
    });

    it('P0 access: legacy refresh NULL adquiere familia y logout anterior revoca su sucesor', async () => {
      const { user, institution } = await createAuthTestData();
      const jwt = app!.get(JwtService);
      const jti = randomUUID();
      const legacyRefresh = await jwt.signAsync(
        { sub: user.id, type: 'refresh', jti },
        {
          secret: process.env.JWT_REFRESH_SECRET,
          expiresIn: 3600,
        },
      );
      const legacyAccess = await jwt.signAsync(
        {
          sub: user.id,
          role: user.role,
          email: user.email,
          institutionId: institution.id,
        },
        {
          issuer: process.env.JWT_ISSUER,
          audience: process.env.JWT_AUDIENCE,
        },
      );
      await prisma.authSession.create({
        data: {
          userId: user.id,
          jti,
          tokenHash: hashRefreshToken(legacyRefresh),
          expiresAt: new Date(Date.now() + 3600000),
        },
      });
      expect(
        (await prisma.authSession.findUniqueOrThrow({ where: { jti } }))
          .familyId,
      ).toBeNull();
      expect((await me(legacyAccess)).status).toBe(200);
      const rotated = await request(app!.getHttpServer())
        .post('/auth/refresh')
        .send({ refresh_token: legacyRefresh });
      expect(rotated.status).toBe(201);
      const newClaims = jwt.decode<{ sessionFamilyId: string }>(
        rotated.body.access_token,
      );
      expect(newClaims.sessionFamilyId).toMatch(/^[0-9a-f-]{36}$/);
      expect((await me(rotated.body.access_token)).status).toBe(200);
      expect(
        (
          await request(app!.getHttpServer())
            .post('/auth/logout')
            .send({ refresh_token: legacyRefresh })
        ).status,
      ).toBe(201);
      expect((await me(rotated.body.access_token)).status).toBe(401);
      // Explicit compatibility limit: an old access token without a family
      // cannot be attributed to a device, and expires naturally.
      expect((await me(legacyAccess)).status).toBe(200);
      expect(await activeSessions(user.id)).toBe(0);
    });

    it('P0 access: logout con access solamente cierra esa familia (también super admin)', async () => {
      const admin = await prisma.user.create({
        data: {
          nombres: 'Super',
          apellidos: 'Familia',
          email: 'family-admin@test.edu',
          password: HASHED_PASSWORD,
          mustChangePassword: true,
          role: 'SUPER_ADMIN',
        },
      });
      const first = await login(admin.email);
      const other = await login(admin.email);
      const close = await request(app!.getHttpServer())
        .post('/auth/logout-access')
        .set('Authorization', `Bearer ${first.access_token}`);
      expect(close.status).toBe(201);
      expect(close.body).toEqual({ success: true, revoked: true });
      expect((await me(first.access_token)).status).toBe(401);
      expect(
        (
          await request(app!.getHttpServer())
            .post('/auth/refresh')
            .send({ refresh_token: first.refresh_token })
        ).status,
      ).toBe(401);
      expect((await me(other.access_token)).status).toBe(200);
      expect(await activeSessions(admin.id)).toBe(1);
    });

    it('P0 access: familia ajena o malformada firmada no autoriza la cuenta', async () => {
      const { user, institution } = await createAuthTestData();
      const jwt = app!.get(JwtService);
      const own = await login(user.email);
      const other = await prisma.user.create({
        data: {
          institutionId: institution.id,
          nombres: 'Otro',
          apellidos: 'Actor',
          email: 'family-other@test.edu',
          password: HASHED_PASSWORD,
          role: 'PROFESOR',
        },
      });
      const otherTokens = await login(other.email);
      const otherFamily = jwt.decode<{ sessionFamilyId: string }>(
        otherTokens.access_token,
      ).sessionFamilyId;
      for (const family of [otherFamily, randomUUID(), 'invalid', null]) {
        const token = await jwt.signAsync(
          {
            sub: user.id,
            role: user.role,
            email: user.email,
            institutionId: institution.id,
            sessionFamilyId: family,
          },
          {
            issuer: process.env.JWT_ISSUER,
            audience: process.env.JWT_AUDIENCE,
          },
        );
        expect((await me(token)).status).toBe(401);
      }
      expect((await me(own.access_token)).status).toBe(200);
      expect((await me(otherTokens.access_token)).status).toBe(200);
    });

    it('P0 reset: un enlace concurrente cambia contraseña solo una vez y revoca otras credenciales', async () => {
      const { user } = await createAuthTestData();
      const pair = await login(user.email);
      const token = 'synthetic-concurrent-reset-token';
      const other = 'synthetic-other-reset-token';
      for (const value of [token, other])
        await prisma.passwordResetToken.create({
          data: {
            userId: user.id,
            token: hashPasswordResetToken(value),
            expiresAt: new Date(Date.now() + 60000),
          },
        });
      const passwords = ['NewResetAlpha123!', 'NewResetBeta123!'];
      const responses = await Promise.all(
        passwords.map((password) =>
          request(app!.getHttpServer())
            .post('/auth/reset-password')
            .send({ token, password, confirmPassword: password }),
        ),
      );
      expect(responses.map((r) => r.status).sort()).toEqual([201, 400]);
      const stored = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(stored.authVersion).toBe(user.authVersion + 1);
      expect(
        await bcrypt.compare(
          passwords[responses.findIndex((r) => r.status === 201)],
          stored.password,
        ),
      ).toBe(true);
      expect(
        await prisma.passwordResetToken.count({
          where: { userId: user.id, usedAt: null },
        }),
      ).toBe(0);
      expect((await me(pair.access_token)).status).toBe(401);
      expect(await activeSessions(user.id)).toBe(0);
    });

    it('P0 logout: revoca el sucesor de un refresh anterior, sin cerrar otros dispositivos', async () => {
      const { user } = await createAuthTestData();
      const first = await login(user.email);
      const otherDevice = await login(user.email);
      const postToken = (path: string, token: string) =>
        request(app!.getHttpServer()).post(path).send({ refresh_token: token });
      const second = await postToken('/auth/refresh', first.refresh_token);
      expect(second.status).toBe(201);
      const third = await postToken('/auth/refresh', second.body.refresh_token);
      expect(third.status).toBe(201);
      expect(
        (await postToken('/auth/logout', first.refresh_token)).status,
      ).toBe(201);
      expect(
        (await postToken('/auth/logout', first.refresh_token)).status,
      ).toBe(201);
      expect(
        (await postToken('/auth/refresh', third.body.refresh_token)).status,
      ).toBe(401);
      expect(
        (await postToken('/auth/refresh', otherDevice.refresh_token)).status,
      ).toBe(201);
      expect(await activeSessions(user.id)).toBe(1);
    });

    it('P0 refresh: compatibilidad bcrypt previa y hash completo en sucesor', async () => {
      const { user } = await createAuthTestData();
      const initial = await login(user.email);
      const jwt = app!.get(JwtService);
      const decoded = jwt.decode<{ jti: string; sessionFamilyId: string }>(
        initial.refresh_token,
      );
      const row = await prisma.authSession.findUniqueOrThrow({
        where: { jti: decoded.jti },
      });
      expect(row.tokenHash).toMatch(/^sha256:[0-9a-f]{64}$/);
      // Different, correctly signed token with same identity/JTI must not
      // authorize a newly issued session (bcrypt truncates JWT at 72 bytes).
      const substituted = await jwt.signAsync(
        {
          sub: user.id,
          type: 'refresh',
          jti: decoded.jti,
          sessionFamilyId: decoded.sessionFamilyId,
        },
        {
          secret: process.env.JWT_REFRESH_SECRET,
          expiresIn: 120,
        },
      );
      const postToken = (path: string, token: string) =>
        request(app!.getHttpServer()).post(path).send({ refresh_token: token });
      expect((await postToken('/auth/refresh', substituted)).status).toBe(401);
      expect((await postToken('/auth/logout', substituted)).status).toBe(401);
      await prisma.authSession.update({
        where: { id: row.id },
        data: { tokenHash: await bcrypt.hash(initial.refresh_token, 10) },
      });
      const rotated = await postToken('/auth/refresh', initial.refresh_token);
      expect(rotated.status).toBe(201);
      const current = await prisma.authSession.findFirstOrThrow({
        where: { userId: user.id, revokedAt: null },
      });
      expect(current.tokenHash).toMatch(/^sha256:[0-9a-f]{64}$/);
      expect(
        (await postToken('/auth/logout', initial.refresh_token)).status,
      ).toBe(201);
      expect(await activeSessions(user.id)).toBe(0);
    });

    it('P0 logout: refresh concurrente no deja un sucesor activo', async () => {
      const { user } = await createAuthTestData();
      const initial = await login(user.email);
      const postToken = (path: string, token: string) =>
        request(app!.getHttpServer()).post(path).send({ refresh_token: token });
      const [refresh, logout] = await Promise.all([
        postToken('/auth/refresh', initial.refresh_token),
        postToken('/auth/logout', initial.refresh_token),
      ]);
      expect([201, 401]).toContain(refresh.status);
      expect(logout.status).toBe(201);
      expect(await activeSessions(user.id)).toBe(0);
      if (refresh.status === 201) {
        expect(
          (await postToken('/auth/refresh', refresh.body.refresh_token)).status,
        ).toBe(401);
      }
    });

    it('P0 tokens: JWT inválido, expirado o de otra identidad nunca provoca 500 ni revocación', async () => {
      const { user } = await createAuthTestData();
      const initial = await login(user.email);
      const jwt = app!.get(JwtService);
      const decoded = jwt.decode<{ jti: string }>(initial.refresh_token);
      const secret = process.env.JWT_REFRESH_SECRET!;
      const options = { secret, expiresIn: 60 };
      const invalid = [
        'invalid-refresh-token-not-a-jwt',
        initial.refresh_token.slice(0, -8) + 'invalidx',
        initial.access_token,
        await jwt.signAsync(
          { sub: user.id, type: 'refresh', jti: decoded.jti },
          { secret, expiresIn: -1 },
        ),
        await jwt.signAsync(
          { sub: user.id + 100000, type: 'refresh', jti: decoded.jti },
          options,
        ),
        await jwt.signAsync(
          { sub: user.id, type: 'access', jti: decoded.jti },
          options,
        ),
        await jwt.signAsync(
          { sub: String(user.id), type: 'refresh', jti: decoded.jti },
          options,
        ),
        await jwt.signAsync(
          { sub: user.id, type: 'refresh', jti: decoded.jti },
          { ...options, algorithm: 'HS384' },
        ),
      ];
      for (const token of invalid) {
        for (const path of ['/auth/refresh', '/auth/logout']) {
          expect(
            (
              await request(app!.getHttpServer())
                .post(path)
                .send({ refresh_token: token })
            ).status,
          ).toBe(401);
        }
      }
      expect(await activeSessions(user.id)).toBe(1);
      expect(
        (
          await request(app!.getHttpServer())
            .post('/auth/refresh')
            .send({ refresh_token: initial.refresh_token })
        ).status,
      ).toBe(201);
    });

    it('P0 sesión: suspensión revierte el cambio de estado si falla la revocación', async () => {
      const { user, institution } = await createAuthTestData();
      await login(user.email);
      const token = await platform();
      // Only the guarded disposable integration database; inject a failure
      // directly into the real PostgreSQL write, not an application mock.
      await prisma.$executeRaw`CREATE FUNCTION qa_reject_revocation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic revocation failure'; END; $$`;
      try {
        await prisma.$executeRaw`CREATE TRIGGER qa_reject_revocation BEFORE UPDATE ON "AuthSession" FOR EACH ROW EXECUTE FUNCTION qa_reject_revocation()`;
        const res = await request(app.getHttpServer())
          .patch(`/institutions/${institution.publicId}`)
          .set('Authorization', `Bearer ${token}`)
          .send({ activa: false });
        expect(res.status).toBeGreaterThanOrEqual(400);
        expect(
          (
            await prisma.institution.findUniqueOrThrow({
              where: { id: institution.id },
            })
          ).activa,
        ).toBe(true);
        expect(await activeSessions(user.id)).toBe(1);
      } finally {
        await prisma.$executeRaw`DROP TRIGGER IF EXISTS qa_reject_revocation ON "AuthSession"`;
        await prisma.$executeRaw`DROP FUNCTION IF EXISTS qa_reject_revocation()`;
      }
    });

    it('P0 sesión: suspensión repara sesiones pendientes incluso si colegio ya está inactivo', async () => {
      const { user, institution } = await createAuthTestData();
      const tokens = await login(user.email);
      const token = await platform();
      // Simulate a partially completed old suspension.
      await prisma.institution.update({
        where: { id: institution.id },
        data: { activa: false },
      });
      const url = `/institutions/${institution.publicId}`;
      expect(
        (
          await request(app.getHttpServer())
            .patch(url)
            .set('Authorization', `Bearer ${token}`)
            .send({ activa: false })
        ).status,
      ).toBe(200);
      expect(await activeSessions(user.id)).toBe(0);
      expect(
        (
          await request(app.getHttpServer())
            .patch(url)
            .set('Authorization', `Bearer ${token}`)
            .send({ activa: true })
        ).status,
      ).toBe(200);
      expect(
        (
          await request(app.getHttpServer())
            .post('/auth/refresh')
            .send({ refresh_token: tokens.refresh_token })
        ).status,
      ).toBe(401);
    });

    it('P0 sesión: suspender un colegio no revoca sesiones de otro ni del administrador global', async () => {
      const { institution, user } = await createAuthTestData();
      const other = await prisma.institution.create({
        data: { nombre: 'Otro colegio', slug: 'other-auth-school' },
      });
      const otherUser = await prisma.user.create({
        data: {
          institutionId: other.id,
          nombres: 'Otro',
          apellidos: 'Docente',
          email: 'other-auth@test.edu',
          role: 'PROFESOR',
          password: HASHED_PASSWORD,
        },
      });
      await login(user.email);
      const otherTokens = await login(otherUser.email);
      const token = await platform();
      expect(
        (
          await request(app.getHttpServer())
            .patch(`/institutions/${institution.publicId}`)
            .set('Authorization', `Bearer ${token}`)
            .send({ activa: false })
        ).status,
      ).toBe(200);
      expect(await activeSessions(user.id)).toBe(0);
      expect(await activeSessions(otherUser.id)).toBe(1);
      expect(
        (
          await request(app.getHttpServer())
            .post('/auth/refresh')
            .send({ refresh_token: otherTokens.refresh_token })
        ).status,
      ).toBe(201);
      const admin = await prisma.user.findUniqueOrThrow({
        where: { email: 'platform-auth@test.edu' },
      });
      expect(await activeSessions(admin.id)).toBe(1);
    });

    it('P0 sesión: refresh y login concurrentes con suspensión no dejan sesiones activas del colegio', async () => {
      const { user, institution } = await createAuthTestData();
      const tokens = await login(user.email);
      const token = await platform();
      const url = `/institutions/${institution.publicId}`;
      const [refresh, newLogin, suspension] = await Promise.all([
        request(app.getHttpServer())
          .post('/auth/refresh')
          .send({ refresh_token: tokens.refresh_token }),
        request(app.getHttpServer())
          .post('/auth/login')
          .send({ email: user.email, password: TEST_PASSWORD }),
        request(app.getHttpServer())
          .patch(url)
          .set('Authorization', `Bearer ${token}`)
          .send({ activa: false }),
      ]);
      expect([201, 401]).toContain(refresh.status);
      expect([201, 401]).toContain(newLogin.status);
      expect(suspension.status).toBe(200);
      expect(await activeSessions(user.id)).toBe(0);
      expect(
        (
          await request(app.getHttpServer())
            .patch(url)
            .set('Authorization', `Bearer ${token}`)
            .send({ activa: true })
        ).status,
      ).toBe(200);
      for (const candidate of [
        tokens.refresh_token,
        refresh.body.refresh_token,
        newLogin.body.refresh_token,
      ].filter(Boolean)) {
        expect(
          (
            await request(app.getHttpServer())
              .post('/auth/refresh')
              .send({ refresh_token: candidate })
          ).status,
        ).toBe(401);
      }
      expect((await login(user.email)).refresh_token).toBeTruthy();
    });
  });

  // ─── POST /auth/login ────────────────────────────────────────────────────

  describe('POST /auth/login', () => {
    it('login exitoso con credenciales válidas → 201, recibe access_token y refresh_token', async () => {
      const { user } = await createAuthTestData();

      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: user.email, password: TEST_PASSWORD });

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('access_token');
      expect(res.body).toHaveProperty('refresh_token');
      expect(res.body).toHaveProperty('user');
      expect(res.body.user.id).toBe(user.publicId);
      expect(res.body.user.email).toBe(user.email);
      expect(res.body.user.role).toBe('PROFESOR');
      expect(res.body.user).not.toHaveProperty('password');
    });

    it('login con email inexistente → 401', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'noexiste@test.edu', password: TEST_PASSWORD });

      expect(res.status).toBe(401);
    });

    it('login con contraseña incorrecta → 401', async () => {
      const { user } = await createAuthTestData();

      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: user.email, password: 'WrongPass1!' });

      expect(res.status).toBe(401);
    });

    it('login con campos vacíos → 400', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({});

      expect(res.status).toBe(400);
    });
  });

  // ─── POST /auth/refresh ──────────────────────────────────────────────────

  describe('POST /auth/refresh', () => {
    it('refresh exitoso con token válido → 201, nuevo access_token', async () => {
      const { user } = await createAuthTestData();

      const loginRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: user.email, password: TEST_PASSWORD });

      expect(loginRes.status).toBe(201);
      const { refresh_token } = loginRes.body;

      const refreshRes = await request(app.getHttpServer())
        .post('/auth/refresh')
        .send({ refresh_token });

      expect(refreshRes.status).toBe(201);
      expect(refreshRes.body).toHaveProperty('access_token');
      expect(refreshRes.body).toHaveProperty('refresh_token');
      // El access token puede coincidir si ambos se firman en el mismo segundo.
      expect(refreshRes.body.refresh_token).not.toBe(
        loginRes.body.refresh_token,
      );
    });

    it('refresh sin token → 400', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/refresh')
        .send({});

      expect(res.status).toBe(400);
    });
  });

  // ─── POST /auth/logout ───────────────────────────────────────────────────

  describe('POST /auth/logout', () => {
    it('logout exitoso → 201, sesión revocada y refresh token ya no funciona', async () => {
      const { user } = await createAuthTestData();

      const loginRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: user.email, password: TEST_PASSWORD });

      const { refresh_token } = loginRes.body;

      const logoutRes = await request(app.getHttpServer())
        .post('/auth/logout')
        .send({ refresh_token });

      expect(logoutRes.status).toBe(201);
      expect(logoutRes.body).toEqual({ success: true });

      // Intentar refresh con el token revocado debe fallar
      const refreshRes = await request(app.getHttpServer())
        .post('/auth/refresh')
        .send({ refresh_token });

      expect(refreshRes.status).toBe(401);
    });
  });

  // ─── Tenant isolation ────────────────────────────────────────────────────

  describe('Tenant isolation en auth', () => {
    it('refresh token de usuario A no puede ser usado por usuario B de otra institución', async () => {
      const runId = Date.now();

      const institutionA = await prisma.institution.create({
        data: { nombre: 'Colegio A', slug: `colegio-a-${runId}` },
      });
      const institutionB = await prisma.institution.create({
        data: { nombre: 'Colegio B', slug: `colegio-b-${runId}` },
      });

      const userA = await prisma.user.create({
        data: {
          institutionId: institutionA.id,
          nombres: 'Docente',
          apellidos: 'A',
          email: `docente.a.${runId}@test.edu`,
          password: HASHED_PASSWORD,
          role: 'PROFESOR',
        },
      });
      const userB = await prisma.user.create({
        data: {
          institutionId: institutionB.id,
          nombres: 'Docente',
          apellidos: 'B',
          email: `docente.b.${runId}@test.edu`,
          password: HASHED_PASSWORD,
          role: 'PROFESOR',
        },
      });

      // Login con usuario A
      const loginA = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: userA.email, password: TEST_PASSWORD });
      expect(loginA.status).toBe(201);
      expect(loginA.body.user.institutionId).toBe(institutionA.id);

      // Login con usuario B
      const loginB = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: userB.email, password: TEST_PASSWORD });
      expect(loginB.status).toBe(201);
      expect(loginB.body.user.institutionId).toBe(institutionB.id);

      // Tokens pertenecen a usuarios distintos
      expect(loginA.body.access_token).not.toBe(loginB.body.access_token);
      expect(loginA.body.refresh_token).not.toBe(loginB.body.refresh_token);

      // Refresh con token de A devuelve datos de A, no de B
      const refreshA = await request(app.getHttpServer())
        .post('/auth/refresh')
        .send({ refresh_token: loginA.body.refresh_token });
      expect(refreshA.status).toBe(201);
      expect(refreshA.body.user.id).toBe(userA.publicId);
      expect(refreshA.body.user.institutionId).toBe(institutionA.id);

      // Refresh con token de B devuelve datos de B, no de A
      const refreshB = await request(app.getHttpServer())
        .post('/auth/refresh')
        .send({ refresh_token: loginB.body.refresh_token });
      expect(refreshB.status).toBe(201);
      expect(refreshB.body.user.id).toBe(userB.publicId);
      expect(refreshB.body.user.institutionId).toBe(institutionB.id);
    });
  });
});
