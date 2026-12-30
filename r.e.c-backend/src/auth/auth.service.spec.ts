import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { LoginAttemptsService } from './login-attempts.service';
import { hashRefreshToken } from './refresh-token-hash.util';
const JTI = 'b534a9f0-9a3a-4b36-8177-1138201ab344';
const expires = () => Math.floor(Date.now() / 1000) + 3600;

const HASHED_PASSWORD = bcrypt.hashSync('secret123', 10);

const baseUser = {
  authVersion: 0,
  id: 1,
  publicId: 'uuid-user-1',
  nombres: 'Ana',
  apellidos: 'Gómez',
  email: 'ana@test.edu',
  role: 'PROFESOR',
  password: HASHED_PASSWORD,
  institutionId: 10,
  institution: {
    id: 10,
    nombre: 'Colegio Test',
    slug: 'colegio-test',
    activa: true,
    authVersion: 0,
  },
};

function makePrisma() {
  return {
    user: {
      findUnique: jest.fn(),
    },
    authSession: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
  };
}

function makeJwt() {
  return {
    signAsync: jest.fn().mockResolvedValue('mock-token'),
    verifyAsync: jest.fn(),
    decode: jest
      .fn()
      .mockReturnValue({ exp: Math.floor(Date.now() / 1000) + 3600 }),
  };
}

const loginAttemptsMock = () => ({
  getCount: jest.fn().mockResolvedValue({ count: 0, ttl: 0 }),
  increment: jest.fn().mockResolvedValue({ count: 1, ttl: 900 }),
  reset: jest.fn().mockResolvedValue(undefined),
});

describe('AuthService', () => {
  let service: AuthService;
  let prisma: ReturnType<typeof makePrisma>;
  let jwt: ReturnType<typeof makeJwt>;
  let loginAttempts: ReturnType<typeof loginAttemptsMock>;
  const tracker = 'ip:test';

  beforeEach(async () => {
    prisma = makePrisma();
    prisma.$transaction.mockImplementation((fn) => fn(prisma));
    prisma.$queryRaw.mockImplementation((query: TemplateStringsArray) =>
      Promise.resolve(
        query.join('').includes('FROM "User"')
          ? [baseUser]
          : [{ id: 10, activa: true, maxUsers: 500, authVersion: 0 }],
      ),
    );
    jwt = makeJwt();
    loginAttempts = loginAttemptsMock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, fallback?: string) => fallback),
          },
        },
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwt },
        { provide: MailService, useValue: { sendPasswordReset: jest.fn() } },
        { provide: LoginAttemptsService, useValue: loginAttempts },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  // ─── validateUser ───────────────────────────────────────────────────────────
  describe('validateUser', () => {
    it('retorna el usuario cuando credenciales son correctas', async () => {
      prisma.user.findUnique.mockResolvedValue(baseUser);
      const result = await service.validateUser('ana@test.edu', 'secret123');
      expect(result.id).toBe(1);
      expect(result.email).toBe('ana@test.edu');
    });

    it('lanza UnauthorizedException si el usuario no existe', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(
        service.validateUser('noexiste@test.edu', 'pass'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('lanza UnauthorizedException si la contraseña es incorrecta', async () => {
      prisma.user.findUnique.mockResolvedValue(baseUser);
      await expect(
        service.validateUser('ana@test.edu', 'wrong'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('lanza UnauthorizedException si la institución está inactiva', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...baseUser,
        role: 'PROFESOR',
        institution: { ...baseUser.institution, activa: false },
      });
      await expect(
        service.validateUser('ana@test.edu', 'secret123'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('SUPER_ADMIN asociado no puede loguear con institución inactiva', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...baseUser,
        role: 'SUPER_ADMIN',
        institution: { ...baseUser.institution, activa: false },
      });
      await expect(
        service.validateUser('ana@test.edu', 'secret123'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('normaliza el email (trim + lowercase) antes de buscar', async () => {
      prisma.user.findUnique.mockResolvedValue(baseUser);
      await service.validateUser('  ANA@TEST.EDU  ', 'secret123');
      expect(prisma.user.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { email: 'ana@test.edu' } }),
      );
    });
  });

  // ─── login ──────────────────────────────────────────────────────────────────
  describe('login', () => {
    beforeEach(() => {
      prisma.user.findUnique.mockResolvedValue(baseUser);
      prisma.authSession.create.mockResolvedValue({ id: 99 });
    });

    it('devuelve access_token, refresh_token y user', async () => {
      const result = await service.login('ana@test.edu', 'secret123', tracker);
      expect(result).toHaveProperty('access_token');
      expect(result).toHaveProperty('refresh_token');
      expect(result.user.id).toBe('uuid-user-1');
      expect(result.user).not.toHaveProperty('password');
    });

    it('crea una AuthSession en la BD', async () => {
      await service.login('ana@test.edu', 'secret123', tracker);
      expect(prisma.authSession.create).toHaveBeenCalledTimes(1);
      expect(prisma.authSession.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ userId: 1 }),
        }),
      );
    });

    it('propaga UnauthorizedException si las credenciales son inválidas', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.login('x@test.edu', 'bad', tracker)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  // ─── refresh ────────────────────────────────────────────────────────────────
  describe('refresh', () => {
    const session = {
      id: 50,
      userId: 1,
      jti: JTI,
      tokenHash: bcrypt.hashSync('old-refresh', 10),
      expiresAt: new Date(Date.now() + 86400000),
      revokedAt: null,
      replacedById: null,
    };

    it('lanza UnauthorizedException si el payload no es tipo refresh', async () => {
      jwt.verifyAsync.mockResolvedValue({ sub: 1, type: 'access', jti: 'x' });
      await expect(service.refresh('bad-token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('lanza UnauthorizedException si la sesión fue revocada', async () => {
      jwt.verifyAsync.mockResolvedValue({
        sub: 1,
        type: 'refresh',
        jti: JTI,
        exp: expires(),
      });
      prisma.authSession.findUnique.mockResolvedValue({
        ...session,
        revokedAt: new Date(),
      });
      await expect(service.refresh('any')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('lanza UnauthorizedException si la sesión expiró', async () => {
      jwt.verifyAsync.mockResolvedValue({
        sub: 1,
        type: 'refresh',
        jti: JTI,
        exp: expires(),
      });
      prisma.authSession.findUnique.mockResolvedValue({
        ...session,
        expiresAt: new Date(Date.now() - 1000),
      });
      await expect(service.refresh('any')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('lanza UnauthorizedException si el token no coincide con el hash', async () => {
      jwt.verifyAsync.mockResolvedValue({
        sub: 1,
        type: 'refresh',
        jti: JTI,
        exp: expires(),
      });
      prisma.authSession.findUnique.mockResolvedValue(session);
      await expect(service.refresh('token-que-no-coincide')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('lanza UnauthorizedException si el userId no coincide con sub', async () => {
      jwt.verifyAsync.mockResolvedValue({
        sub: 99,
        type: 'refresh',
        jti: JTI,
        exp: expires(),
      });
      prisma.authSession.findUnique.mockResolvedValue(session); // userId: 1
      await expect(service.refresh('any')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  // ─── logout ─────────────────────────────────────────────────────────────────
  describe('logout', () => {
    const token = 'valid-refresh';
    const session = { id: 50, userId: 1, tokenHash: hashRefreshToken(token) };
    beforeEach(() => {
      jwt.verifyAsync.mockResolvedValue({
        sub: 1,
        type: 'refresh',
        jti: JTI,
        exp: expires(),
      });
      prisma.authSession.findUnique.mockResolvedValue(session);
    });

    it('revoca la cadena con el mismo bloqueo de usuario que refresh', async () => {
      await service.logout(token);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.$queryRaw.mock.calls[0][0].join('')).toContain(
        'FOR NO KEY UPDATE',
      );
      expect(prisma.$executeRaw.mock.calls[0][0].join('')).toContain(
        'WITH RECURSIVE chain',
      );
      expect(prisma.$executeRaw.mock.calls[0].slice(1)).toEqual([50, 1, 1, 1]);
    });

    it('no falla si la sesión ya no existe', async () => {
      prisma.authSession.findUnique.mockResolvedValue(null);
      await expect(service.logout(token)).resolves.toBeUndefined();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rechaza una sesión de otro usuario o un hash diferente', async () => {
      prisma.authSession.findUnique.mockResolvedValueOnce({
        ...session,
        userId: 99,
      });
      await expect(service.logout(token)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(service.logout('wrong-token')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('traduce los errores JWT a 401 antes de consultar la base', async () => {
      jwt.verifyAsync.mockRejectedValue(new Error('jwt expired'));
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
      { sub: 1, type: 'access', jti: JTI, exp: expires() },
      { sub: 1, type: 'refresh', jti: JTI },
      { sub: 1, type: 'refresh', jti: 'invalid', exp: expires() },
    ])(
      'rechaza claims incorrectos sin consultar la base: %j',
      async (payload) => {
        jwt.verifyAsync.mockResolvedValue(payload);
        await expect(service.logout(token)).rejects.toThrow(
          UnauthorizedException,
        );
        await expect(service.refresh(token)).rejects.toThrow(
          UnauthorizedException,
        );
        expect(prisma.authSession.findUnique).not.toHaveBeenCalled();
      },
    );
  });
});
