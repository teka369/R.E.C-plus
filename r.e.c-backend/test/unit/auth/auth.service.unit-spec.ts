import {
  HttpException,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import {
  AuthService,
  type AuthTokensResponse,
} from '../../../src/auth/auth.service';
import { hashPasswordResetToken } from '../../../src/auth/password-reset-token.util';
import { hashRefreshToken } from '../../../src/auth/refresh-token-hash.util';
const JTI = 'b534a9f0-9a3a-4b36-8177-1138201ab344';
const GHOST_JTI = 'b534a9f0-9a3a-4b36-8177-1138201ab345';
const expires = () => Math.floor(Date.now() / 1000) + 3600;

jest.mock('bcryptjs', () => ({
  compare: jest.fn(),
  hash: jest.fn(),
}));

describe('AuthService (unit)', () => {
  const prisma = {
    user: { findUnique: jest.fn(), update: jest.fn() },
    authSession: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    passwordResetToken: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
  };

  const jwt = {
    signAsync: jest.fn(),
    verifyAsync: jest.fn(),
    decode: jest.fn(),
  };

  const mail = {
    sendPasswordReset: jest.fn().mockResolvedValue(undefined),
  };

  const loginAttempts = {
    getCount: jest.fn<Promise<{ count: number; ttl: number }>, [string]>(),
    increment: jest.fn<Promise<{ count: number; ttl: number }>, [string]>(),
    reset: jest.fn<Promise<void>, [string]>(),
  };

  const configService = {
    get: jest.fn((key: string, defaultValue?: string) => {
      const map: Record<string, string> = {
        JWT_ISSUER: 'unit-issuer',
        JWT_AUDIENCE: 'unit-audience',
        JWT_EXPIRES: '15m',
      };
      if (key in map) return map[key];
      return defaultValue;
    }),
  };

  const tr = 'ip:unit';

  let service: AuthService;
  const compareMock = bcrypt.compare as jest.Mock;
  const hashMock = bcrypt.hash as jest.Mock;

  const fakeUser = {
    authVersion: 0,
    id: 10,
    publicId: 'uuid-user-10',
    nombres: 'Ana',
    apellidos: 'Perez',
    email: 'ana@test.dev',
    password: 'hash-db',
    role: 'SECRETARIA',
    institutionId: 2,
    institution: {
      id: 2,
      nombre: 'Colegio',
      slug: 'colegio',
      activa: true,
      authVersion: 0,
    },
  };

  const setupTokenIssuance = () => {
    jwt.signAsync
      .mockResolvedValueOnce('access-token-1')
      .mockResolvedValueOnce('refresh-token-1');
    jwt.decode.mockReturnValue({ exp: Math.floor(Date.now() / 1000) + 3600 });
    prisma.authSession.create.mockResolvedValue({ id: 999 });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.JWT_SECRET = 'unit-secret-32-characters-minimum!';
    process.env.JWT_REFRESH_SECRET = 'unit-refresh-secret-32-chars-minimum!';
    process.env.JWT_REFRESH_EXPIRES = '30d';
    prisma.authSession.create.mockResolvedValue({ id: 999 });
    prisma.$transaction.mockImplementation((fn) => fn(prisma));
    prisma.$queryRaw.mockImplementation((query: TemplateStringsArray) =>
      Promise.resolve(
        query.join('').includes('FROM "User"')
          ? [fakeUser]
          : [{ id: 2, activa: true, maxUsers: 500, authVersion: 0 }],
      ),
    );
    prisma.authSession.updateMany.mockResolvedValue({ count: 1 });
    loginAttempts.getCount.mockResolvedValue({ count: 0, ttl: 0 });
    loginAttempts.increment.mockResolvedValue({ count: 1, ttl: 900 });
    service = new AuthService(
      prisma as never,
      jwt as never,
      mail as never,
      loginAttempts as never,
      configService as never,
    );
  });

  // ─── login ─────────────────────────────────────────────────────────────

  describe('login', () => {
    it('entrega access y refresh y persiste sesión', async () => {
      prisma.user.findUnique.mockResolvedValue(fakeUser);
      compareMock.mockResolvedValue(true);
      setupTokenIssuance();

      const result: AuthTokensResponse = await service.login(
        ' ana@test.dev ',
        'Password!',
        tr,
      );

      expect(result.access_token).toBe('access-token-1');
      expect(result.refresh_token).toBe('refresh-token-1');
      expect(prisma.authSession.create).toHaveBeenCalled();
      expect(result.user).toMatchObject({
        id: 'uuid-user-10',
        role: 'SECRETARIA',
        institutionId: 2,
      });
    });

    it('rechaza emisión si el colegio se suspendió y reactivó durante el login', async () => {
      prisma.user.findUnique.mockResolvedValue(fakeUser);
      compareMock.mockResolvedValue(true);
      setupTokenIssuance();
      prisma.$queryRaw
        .mockResolvedValueOnce([fakeUser])
        .mockResolvedValueOnce([
          { id: 2, activa: true, maxUsers: 500, authVersion: 1 },
        ]);
      await expect(
        service.login('ana@test.dev', 'Password!', tr),
      ).rejects.toThrow(UnauthorizedException);
      expect(prisma.authSession.create).not.toHaveBeenCalled();
    });

    it('normaliza email con trim y toLowerCase', async () => {
      prisma.user.findUnique.mockResolvedValue(fakeUser);
      compareMock.mockResolvedValue(true);
      setupTokenIssuance();

      await service.login('  ANA@Test.DEV  ', 'Password!', tr);

      expect(prisma.user.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { email: 'ana@test.dev' },
        }),
      );
    });

    it('lanza UnauthorizedException si el usuario no existe', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login('noexiste@test.dev', 'pass', tr),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('lanza UnauthorizedException si la contraseña es incorrecta', async () => {
      prisma.user.findUnique.mockResolvedValue(fakeUser);
      compareMock.mockResolvedValue(false);

      await expect(service.login('ana@test.dev', 'wrong', tr)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('no autentica si el tracker ya acumula 5 fallos', async () => {
      loginAttempts.getCount.mockResolvedValue({ count: 5, ttl: 900 });

      await expect(
        service.login('ana@test.dev', 'Password!', tr),
      ).rejects.toBeInstanceOf(HttpException);
      await expect(
        service.login('ana@test.dev', 'Password!', tr),
      ).rejects.toMatchObject({ status: 429 });
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('bloquea en el quinto fallo sin subir el límite', async () => {
      prisma.user.findUnique.mockResolvedValue(fakeUser);
      compareMock.mockResolvedValue(false);
      loginAttempts.getCount.mockResolvedValue({ count: 4, ttl: 900 });
      loginAttempts.increment.mockResolvedValue({ count: 5, ttl: 899 });

      await expect(
        service.login('ana@test.dev', 'wrong', tr),
      ).rejects.toMatchObject({ status: 429 });
      expect(loginAttempts.increment).toHaveBeenCalledWith(tr);
    });

    it('lanza UnauthorizedException si la institución está inactiva', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...fakeUser,
        institution: { ...fakeUser.institution, activa: false },
      });
      compareMock.mockResolvedValue(true);

      await expect(
        service.login('ana@test.dev', 'Password!', tr),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('rechaza login de SUPER_ADMIN asociado a institución inactiva', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...fakeUser,
        role: 'SUPER_ADMIN',
        institution: { ...fakeUser.institution, activa: false },
      });
      compareMock.mockResolvedValue(true);
      await expect(
        service.login('ana@test.dev', 'Password!', tr),
      ).rejects.toThrow(UnauthorizedException);
    });

    it.each([
      { role: 'SUPER_ADMIN', institutionId: 2 },
      { role: 'SECRETARIA', institutionId: null },
      { role: 'PROFESOR', institutionId: null },
      { role: 'ESTUDIANTE', institutionId: null },
    ])('rejects invalid role/school at login: %j', async (scope) => {
      prisma.user.findUnique.mockResolvedValue({
        ...fakeUser,
        ...scope,
        institution: scope.institutionId ? fakeUser.institution : null,
      });
      compareMock.mockResolvedValue(true);
      await expect(
        service.login(fakeUser.email, 'Password!', tr),
      ).rejects.toThrow('Credenciales inválidas');
      expect(jwt.signAsync).not.toHaveBeenCalled();
      expect(prisma.authSession.create).not.toHaveBeenCalled();
    });

    it('mapea usuario sin institución correctamente', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...fakeUser,
        role: 'SUPER_ADMIN',
        institutionId: null,
        institution: null,
      });
      prisma.$queryRaw.mockResolvedValueOnce([
        { ...fakeUser, role: 'SUPER_ADMIN', institutionId: null },
      ]);
      compareMock.mockResolvedValue(true);
      setupTokenIssuance();

      const result = await service.login('ana@test.dev', 'Password!', tr);
      expect(result.user.institution).toBeNull();
      expect(result.user.institutionId).toBeNull();
    });
  });

  // ─── refresh ───────────────────────────────────────────────────────────

  describe('refresh', () => {
    const oldSession = {
      id: 50,
      userId: 10,
      jti: JTI,
      tokenHash: '$2b$10$' + 'A'.repeat(53),
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    };

    it('rota sesión, revoca token anterior y emite nuevos tokens', async () => {
      jwt.verifyAsync.mockResolvedValue({
        sub: 10,
        type: 'refresh',
        jti: JTI,
        exp: expires(),
      });
      prisma.authSession.findUnique.mockResolvedValueOnce(oldSession);
      compareMock.mockResolvedValue(true);
      prisma.user.findUnique.mockResolvedValue(fakeUser);
      jwt.signAsync
        .mockResolvedValueOnce('access-token-2')
        .mockResolvedValueOnce('new-refresh-token');
      jwt.decode.mockReturnValue({
        exp: Math.floor(Date.now() / 1000) + 3600,
      });

      const result = await service.refresh('old-refresh-token');

      expect(result.access_token).toBe('access-token-2');
      expect(result.refresh_token).toBe('new-refresh-token');
      expect(prisma.authSession.create.mock.calls[0][0].data.tokenHash).toBe(
        hashRefreshToken('new-refresh-token'),
      );
      expect(prisma.authSession.updateMany).toHaveBeenCalled();
      const updateCall = prisma.authSession.updateMany.mock.calls[0][0];
      expect(updateCall.where.id).toBe(50);
      expect(updateCall.data.revokedAt).toBeInstanceOf(Date);
    });

    it.each([
      { role: 'SUPER_ADMIN', institutionId: 2 },
      { role: 'PROFESOR', institutionId: null },
    ])('rejects refresh for invalid role/school: %j', async (scope) => {
      jwt.verifyAsync.mockResolvedValue({
        sub: 10,
        type: 'refresh',
        jti: JTI,
        exp: expires(),
      });
      prisma.authSession.findUnique.mockResolvedValue(oldSession);
      compareMock.mockResolvedValue(true);
      prisma.user.findUnique.mockResolvedValue({
        ...fakeUser,
        ...scope,
        institution: scope.institutionId ? fakeUser.institution : null,
      });
      await expect(service.refresh('old-refresh-token')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(jwt.signAsync).not.toHaveBeenCalled();
      expect(prisma.authSession.create).not.toHaveBeenCalled();
    });

    it('rechaza token con type distinto de refresh', async () => {
      jwt.verifyAsync.mockResolvedValue({
        sub: 10,
        type: 'access',
        jti: 'some-jti',
      });

      await expect(service.refresh('bad-token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rechaza token sin jti', async () => {
      jwt.verifyAsync.mockResolvedValue({
        sub: 10,
        type: 'refresh',
        jti: null,
      });

      await expect(service.refresh('bad-token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rechaza si la sesión no existe', async () => {
      jwt.verifyAsync.mockResolvedValue({
        sub: 10,
        type: 'refresh',
        jti: GHOST_JTI,
        exp: expires(),
      });
      prisma.authSession.findUnique.mockResolvedValue(null);

      await expect(service.refresh('token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rechaza si userId no coincide con la sesión', async () => {
      jwt.verifyAsync.mockResolvedValue({
        sub: 999,
        type: 'refresh',
        jti: JTI,
        exp: expires(),
      });
      prisma.authSession.findUnique.mockResolvedValue(oldSession);

      await expect(service.refresh('token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rechaza sesión revocada', async () => {
      jwt.verifyAsync.mockResolvedValue({
        sub: 10,
        type: 'refresh',
        jti: JTI,
        exp: expires(),
      });
      prisma.authSession.findUnique.mockResolvedValue({
        ...oldSession,
        revokedAt: new Date(),
      });

      await expect(service.refresh('token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rechaza sesión expirada', async () => {
      jwt.verifyAsync.mockResolvedValue({
        sub: 10,
        type: 'refresh',
        jti: JTI,
        exp: expires(),
      });
      prisma.authSession.findUnique.mockResolvedValue({
        ...oldSession,
        expiresAt: new Date(Date.now() - 60_000),
      });

      await expect(service.refresh('token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rechaza si tokenHash no coincide', async () => {
      jwt.verifyAsync.mockResolvedValue({
        sub: 10,
        type: 'refresh',
        jti: JTI,
        exp: expires(),
      });
      prisma.authSession.findUnique.mockResolvedValue(oldSession);
      compareMock.mockResolvedValue(false);

      await expect(service.refresh('token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rechaza si el usuario ya no existe en DB', async () => {
      jwt.verifyAsync.mockResolvedValue({
        sub: 10,
        type: 'refresh',
        jti: JTI,
        exp: expires(),
      });
      prisma.authSession.findUnique.mockResolvedValue(oldSession);
      compareMock.mockResolvedValue(true);
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.refresh('token')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  // ─── logout ────────────────────────────────────────────────────────────

  describe('logout', () => {
    const token = 'old-refresh-token';
    const session = { id: 50, userId: 10, tokenHash: hashRefreshToken(token) };
    beforeEach(() => {
      jwt.verifyAsync.mockResolvedValue({
        sub: 10,
        type: 'refresh',
        jti: JTI,
        exp: expires(),
      });
      prisma.authSession.findUnique.mockResolvedValue(session);
    });

    it('revoca la cadena bajo el bloqueo de usuario', async () => {
      await service.logout(token);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.$queryRaw.mock.calls[0][0].join('')).toContain(
        'FOR NO KEY UPDATE',
      );
      expect(prisma.$executeRaw.mock.calls[0][0].join('')).toContain(
        'WITH RECURSIVE chain',
      );
      expect(prisma.$executeRaw.mock.calls[0].slice(1)).toEqual([
        50, 10, 10, 10,
      ]);
    });

    it('no hace update si la sesión no existe', async () => {
      prisma.authSession.findUnique.mockResolvedValue(null);
      await service.logout(token);
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });

    it('rechaza identidad incorrecta o token diferente al almacenado', async () => {
      prisma.authSession.findUnique.mockResolvedValueOnce({
        ...session,
        userId: 11,
      });
      await expect(service.logout(token)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(service.logout('wrong-token')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });

    it('JWT malformado o expira: 401 antes de consultar DB', async () => {
      jwt.verifyAsync.mockRejectedValue(new Error('invalid JWT'));
      await expect(service.logout(token)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(service.refresh(token)).rejects.toThrow(
        UnauthorizedException,
      );
      expect(prisma.authSession.findUnique).not.toHaveBeenCalled();
    });

    it.each([
      { sub: 0, type: 'refresh', jti: JTI, exp: expires() },
      { sub: '10', type: 'refresh', jti: JTI, exp: expires() },
      { sub: 10, type: 'access', jti: JTI, exp: expires() },
      { sub: 10, type: 'refresh', jti: JTI },
      { sub: 10, type: 'refresh', jti: 'invalid', exp: expires() },
    ])('rechaza claims incorrectos sin consultar DB: %j', async (payload) => {
      jwt.verifyAsync.mockResolvedValue(payload);
      await expect(service.logout(token)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(service.refresh(token)).rejects.toThrow(
        UnauthorizedException,
      );
      expect(prisma.authSession.findUnique).not.toHaveBeenCalled();
    });
  });

  // ─── recoverByCode ────────────────────────────────────────────────────

  describe('recoverByCode', () => {
    it('no crea token ni lo devuelve aunque el código exista', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 5, codigo: 'COD123' });

      await expect(service.recoverByCode()).rejects.toThrow(/deshabilitada/);
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
      expect(prisma.passwordResetToken.create).not.toHaveBeenCalled();
    });
  });

  // ─── forgotPassword ───────────────────────────────────────────────────

  describe('forgotPassword', () => {
    it('envía email de reset para un usuario existente', async () => {
      process.env.FRONTEND_URL = 'https://app.recedu.co';
      prisma.user.findUnique.mockResolvedValue({
        id: 5,
        email: 'ana@test.dev',
      });
      prisma.passwordResetToken.updateMany.mockResolvedValue({ count: 0 });
      prisma.passwordResetToken.create.mockResolvedValue({ token: 'tok' });
      prisma.$queryRaw.mockResolvedValueOnce([
        { id: 5, email: 'ana@test.dev', authVersion: 0 },
      ]);

      await service.forgotPassword(' ANA@test.dev ');

      expect(mail.sendPasswordReset).toHaveBeenCalledWith(
        'ana@test.dev',
        'https://app.recedu.co/reset-password',
        expect.any(String),
        expect.stringMatching(/^recedu:\/\/reset\?token=/),
      );
      const mailedToken = mail.sendPasswordReset.mock.calls[0][2] as string;
      const stored = prisma.passwordResetToken.create.mock.calls[0][0].data
        .token as string;
      expect(stored).not.toBe(mailedToken);
      expect(stored).toHaveLength(64);
    });

    it('no envía email si el usuario no existe (anti-enumeración)', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await service.forgotPassword('noexiste@test.dev');

      expect(mail.sendPasswordReset).not.toHaveBeenCalled();
    });

    it('usa FRONTEND_URL por defecto si no está definida', async () => {
      delete process.env.FRONTEND_URL;
      prisma.user.findUnique.mockResolvedValue({
        id: 5,
        email: 'ana@test.dev',
      });
      prisma.passwordResetToken.updateMany.mockResolvedValue({ count: 0 });
      prisma.passwordResetToken.create.mockResolvedValue({ token: 'tok' });
      prisma.$queryRaw.mockResolvedValueOnce([
        { id: 5, email: 'ana@test.dev', authVersion: 0 },
      ]);

      await service.forgotPassword('ana@test.dev');

      expect(mail.sendPasswordReset).toHaveBeenCalledWith(
        'ana@test.dev',
        'http://localhost:3000/reset-password',
        expect.any(String),
        expect.stringMatching(/^recedu:\/\/reset\?token=/),
      );
    });
  });

  // ─── resetPassword ────────────────────────────────────────────────────

  describe('resetPassword', () => {
    it('cambia la contraseña y marca el token como usado', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue({
        id: 1,
        userId: 5,
        token: 'valid-token',
        usedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
      });
      hashMock.mockResolvedValue('new-hashed-pass');
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 5, authVersion: 0 }]);
      prisma.passwordResetToken.updateMany.mockResolvedValue({ count: 1 });

      await service.resetPassword('valid-token', 'NewPassword123!');

      expect(prisma.passwordResetToken.findUnique).toHaveBeenCalledWith({
        where: { token: hashPasswordResetToken('valid-token') },
      });
      expect(hashMock).toHaveBeenCalledWith('NewPassword123!', 12);
      expect(prisma.$transaction).toHaveBeenCalled();
    });

    it('rechaza token expirado', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue({
        id: 1,
        userId: 5,
        token: 'expired-token',
        usedAt: null,
        expiresAt: new Date(Date.now() - 60_000),
      });

      await expect(
        service.resetPassword('expired-token', 'NewPass!'),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza token ya usado', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue({
        id: 1,
        userId: 5,
        token: 'used-token',
        usedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
      });

      await expect(
        service.resetPassword('used-token', 'NewPass!'),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza token que no existe', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue(null);

      await expect(
        service.resetPassword('ghost-token', 'NewPass!'),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
