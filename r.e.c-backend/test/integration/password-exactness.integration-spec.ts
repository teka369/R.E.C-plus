import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { createRequestPipes } from '../../src/common/pipes/request-pipes';
import { prismaTestClient as prisma } from '../helpers/prisma-test-client';
import * as bcrypt from 'bcryptjs';
import { hashPasswordResetToken } from '../../src/auth/password-reset-token.util';

const legacy = 'Synthetic-Legacy-2027!';
const exact = '  Sintética Exacta 2027!  ';
const legacyHash = bcrypt.hashSync(legacy, 10);

describe('P0 exact password contract through production HTTP pipes', () => {
  let app: INestApplication<App>;
  let schoolId: number;
  let secretary: string;
  let platform: string;
  const login = (email: string, password: string) =>
    request(app.getHttpServer()).post('/auth/login').send({ email, password });
  const token = async (email: string, password = legacy) => {
    const result = await login(email, password);
    expect(result.status).toBe(201);
    return result.body.access_token as string;
  };
  const createUser = (email: string, password: string) =>
    request(app.getHttpServer())
      .post('/users')
      .set('Authorization', 'Bearer ' + secretary)
      .send({
        nombres: '  Cuenta  ',
        apellidos: 'Sintética',
        email,
        password,
        role: 'ESTUDIANTE',
      });
  const stored = (email: string) =>
    prisma.user.findUniqueOrThrow({ where: { email } });
  const legacyAccount = (email: string, hash = legacyHash) =>
    prisma.user.create({
      data: {
        institutionId: schoolId,
        nombres: 'Cuenta',
        apellidos: 'Anterior',
        email,
        password: hash,
        role: 'ESTUDIANTE',
      },
    });
  const assertExact = async (email: string, password: string) => {
    const user = await stored(email);
    expect(user.passwordExact).toBe(true);
    expect(await bcrypt.compare(password, user.password)).toBe(true);
    expect((await login(email, password)).status).toBe(201);
    return user;
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication({ forceCloseConnections: true });
    app.useGlobalPipes(...createRequestPipes());
    await app.init();
  });
  beforeEach(async () => {
    const school = await prisma.institution.create({
      data: { nombre: 'Colegio Sintético C41', slug: 'c41-passwords' },
    });
    schoolId = school.id;
    const staff = await prisma.user.create({
      data: {
        institutionId: schoolId,
        nombres: 'Secretaría',
        apellidos: 'Sintética',
        email: 'c41-staff@test.edu',
        password: legacyHash,
        role: 'SECRETARIA',
      },
    });
    const admin = await prisma.user.create({
      data: {
        nombres: 'Admin',
        apellidos: 'Sintético',
        email: 'c41-platform@test.edu',
        password: legacyHash,
        role: 'SUPER_ADMIN',
      },
    });
    secretary = await token(staff.email);
    platform = await token(admin.email);
  });
  afterAll(async () => {
    await app?.close();
  });

  it('single creation keeps exact printable whitespace and normalizes ordinary fields only', async () => {
    const email = 'c41-single@test.edu';
    const created = await createUser(email, exact);
    expect(created.status).toBe(201);
    expect(created.body.nombres).toBe('Cuenta');
    expect(created.body).not.toHaveProperty('passwordExact');
    const user = await assertExact(email, exact);
    expect(await bcrypt.compare(exact.trim(), user.password)).toBe(false);
    expect((await login(email, exact.trim())).status).toBe(401);
    expect((await login(email, exact + '\u0000')).status).toBe(401);
    expect((await login(email, exact)).status).toBe(201);
  });

  it('72 bytes is supported; a longer same-prefix candidate cannot authenticate', async () => {
    const email = 'c41-utf8@test.edu';
    const boundary = '🙂'.repeat(18);
    expect(Buffer.byteLength(boundary)).toBe(72);
    expect((await createUser(email, boundary)).status).toBe(201);
    await assertExact(email, boundary);
    expect((await login(email, boundary + 'x')).status).toBe(401);
    expect((await login(email, boundary + '🙂')).status).toBe(401);
    expect((await login(email, boundary)).status).toBe(201);
  });

  it('rejects controls, malformed Unicode, all spaces and over-72-byte issuance explicitly', async () => {
    for (const [index, password] of [
      'Secret\u0000Test123!',
      'Secret\tTest123!',
      'Secret\u0085Test123!',
      'Secret\ud800Test123!',
      '          ',
      '🙂'.repeat(19),
    ].entries()) {
      const email = 'c41-invalid-' + index + '@test.edu';
      expect((await createUser(email, password)).status).toBe(400);
      expect(await prisma.user.count({ where: { email } })).toBe(0);
    }
    // Key rejection still applies even when a "password" property is an object.
    const response = await request(app.getHttpServer())
      .post('/users/bulk')
      .set('Authorization', 'Bearer ' + secretary)
      .set('Content-Type', 'application/json')
      .send('[{"password":{"__proto__":{"polluted":true}}}]');
    expect(response.status).toBe(400);
    expect(response.body.message).toContain('claves no permitidas');
  });

  it('legacy verifier preserves historical login; self-change converts it to exact and revokes tokens', async () => {
    const email = 'c41-legacy@test.edu';
    const original = await legacyAccount(email);
    expect(original.passwordExact).toBe(false);
    const access = await token(email, ' ' + legacy + '\u0000 ');
    const changed = await request(app.getHttpServer())
      .patch('/users/me/password')
      .set('Authorization', 'Bearer ' + access)
      .send({ currentPassword: ' ' + legacy + ' ', newPassword: exact });
    expect(changed.status).toBe(200);
    const user = await assertExact(email, exact);
    expect(user.authVersion).toBe(original.authVersion + 1);
    expect(
      (
        await request(app.getHttpServer())
          .get('/users/me')
          .set('Authorization', 'Bearer ' + access)
      ).status,
    ).toBe(401);
    expect((await login(email, legacy)).status).toBe(401);
    expect((await login(email, exact.trim())).status).toBe(401);
    const fresh = await token(email, exact);
    const mismatch = await request(app.getHttpServer())
      .patch('/users/me/password')
      .set('Authorization', 'Bearer ' + fresh)
      .send({
        currentPassword: exact.trim(),
        newPassword: 'NewExactPassword123!',
      });
    expect(mismatch.status).toBe(400);
    expect((await stored(email)).password).toBe(user.password);
  });

  it('legacy >72-byte hashes remain recoverable through deliberate self-change', async () => {
    const email = 'c41-legacy-long@test.edu';
    const oldPassword = '🙂'.repeat(19);
    const original = await legacyAccount(
      email,
      await bcrypt.hash(oldPassword, 10),
    );
    expect(original.passwordExact).toBe(false);
    const access = await token(email, oldPassword);
    expect(
      (
        await request(app.getHttpServer())
          .patch('/users/me/password')
          .set('Authorization', 'Bearer ' + access)
          .send({ currentPassword: oldPassword, newPassword: exact })
      ).status,
    ).toBe(200);
    await assertExact(email, exact);
    expect((await login(email, oldPassword)).status).toBe(401);
  });

  it('reset confirmation is exact, failed confirmation does not consume token, success rotates mode and sessions', async () => {
    const email = 'c41-reset@test.edu';
    const user = await legacyAccount(email);
    const access = await token(email);
    const resetToken = 'c41-synthetic-reset-link';
    const reset = await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        token: hashPasswordResetToken(resetToken),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const submit = (password: string, confirmPassword: string) =>
      request(app.getHttpServer())
        .post('/auth/reset-password')
        .send({ token: resetToken, password, confirmPassword });
    expect((await submit(exact, exact.trim())).status).toBe(400);
    expect((await submit(exact + '\u0000', exact + '\u0000')).status).toBe(400);
    expect(
      (
        await prisma.passwordResetToken.findUniqueOrThrow({
          where: { id: reset.id },
        })
      ).usedAt,
    ).toBeNull();
    expect((await submit(exact, exact)).status).toBe(201);
    await assertExact(email, exact);
    expect((await submit(exact, exact)).status).toBe(400);
    expect((await login(email, exact.trim())).status).toBe(401);
    expect(
      (
        await request(app.getHttpServer())
          .get('/users/me')
          .set('Authorization', 'Bearer ' + access)
      ).status,
    ).toBe(401);
  });

  it('bulk raw array retains password, rejects invalid row without aborting valid row', async () => {
    const email = 'c41-bulk@test.edu';
    const invalidEmail = 'c41-bulk-invalid@test.edu';
    const r = await request(app.getHttpServer())
      .post('/users/bulk')
      .set('Authorization', 'Bearer ' + secretary)
      .send([
        {
          nombres: 'Cuenta',
          apellidos: 'Válida',
          email,
          password: exact,
          role: 'ESTUDIANTE',
        },
        {
          nombres: 'Cuenta',
          apellidos: 'Inválida',
          email: invalidEmail,
          password: exact + '\u0000',
          role: 'ESTUDIANTE',
        },
      ]);
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ created: 1, failed: 1 });
    expect(await prisma.user.count({ where: { email: invalidEmail } })).toBe(0);
    await assertExact(email, exact);
    expect((await login(email, exact.trim())).status).toBe(401);
  });

  it('nested school provisioning and administrator password reset both issue exact temporary credentials', async () => {
    const email = 'c41-provision@test.edu';
    const provision = (slug: string, password: string) =>
      request(app.getHttpServer())
        .post('/institutions/provision')
        .set('Authorization', 'Bearer ' + platform)
        .send({
          institution: { nombre: 'Colegio nuevo', slug },
          secretarias: [
            { nombres: 'Secretaría', apellidos: 'Nueva', email, password },
          ],
        });
    expect((await provision('c41-bad-school', exact + '\u0000')).status).toBe(
      400,
    );
    expect(
      await prisma.institution.count({ where: { slug: 'c41-bad-school' } }),
    ).toBe(0);
    expect((await provision('c41-new-school', exact)).status).toBe(201);
    const original = await assertExact(email, exact);
    expect(original.mustChangePassword).toBe(true);
    expect((await login(email, exact.trim())).status).toBe(401);
    const temporary = '  ' + 'X'.repeat(68) + '  ';
    expect(Buffer.byteLength(temporary)).toBe(72);
    expect(
      (
        await request(app.getHttpServer())
          .patch('/users/' + original.publicId + '/password')
          .set('Authorization', 'Bearer ' + platform)
          .send({ newPassword: temporary })
      ).status,
    ).toBe(200);
    expect((await login(email, temporary.trim())).status).toBe(401);
    expect((await login(email, temporary + 'X')).status).toBe(401);
    expect((await assertExact(email, temporary)).mustChangePassword).toBe(true);
  });
});
