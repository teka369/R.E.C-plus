import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { TenantBoundaryGuard } from '../../../src/common/guards/tenant-boundary.guard';
import { UserRole } from '../../../src/users/dto/user-role.enum';
import { AppLoggerService } from '../../../src/logger/logger.service';

describe('TenantBoundaryGuard', () => {
  const mockLogger = {
    logTenantViolation: jest.fn(),
  } as unknown as AppLoggerService;

  const mockPrisma = {
    institution: {
      findUnique: jest.fn().mockResolvedValue({ activa: true, authVersion: 0 }),
    },
  };

  const guard = new TenantBoundaryGuard(
    { verify: () => ({}) } as unknown as JwtService,
    mockLogger,
    mockPrisma as any,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.institution.findUnique.mockResolvedValue({
      activa: true,
      authVersion: 0,
    });
  });

  function buildContext(
    user?: {
      userId: number;
      role: UserRole;
      institutionId?: number | null;
      institutionAuthVersion?: number;
    },
    requestOverrides?: {
      params?: Record<string, unknown>;
      query?: Record<string, unknown>;
      body?: Record<string, unknown>;
      headers?: Record<string, unknown>;
    },
  ): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({ user, ...requestOverrides }),
      }),
    } as ExecutionContext;
  }

  it('debe rechazar acceso cross-institution cuando institutionId objetivo no coincide', async () => {
    await expect(
      guard.canActivate(
        buildContext(
          { userId: 9, role: UserRole.SECRETARIA, institutionId: 10 },
          { params: { institutionId: 20 } },
        ),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('debe permitir rutas publicas sin user', async () => {
    await expect(guard.canActivate(buildContext(undefined))).resolves.toBe(
      true,
    );
  });

  it('debe permitir SUPER_ADMIN sin institutionId', async () => {
    await expect(
      guard.canActivate(
        buildContext({
          userId: 1,
          role: UserRole.SUPER_ADMIN,
          institutionId: null,
        }),
      ),
    ).resolves.toBe(true);
  });

  it.each([
    { role: UserRole.SECRETARIA, institutionId: null },
    { role: UserRole.SUPER_ADMIN, institutionId: 10 },
    { role: UserRole.PROFESOR, institutionId: 0 },
  ])(
    'rejects malformed identities before any tenant lookup: %j',
    async (scope) => {
      await expect(
        guard.canActivate(buildContext({ userId: 2, ...scope })),
      ).rejects.toThrow(UnauthorizedException);
      expect(mockPrisma.institution.findUnique).not.toHaveBeenCalled();
    },
  );

  it('debe permitir actor tenant con institutionId', async () => {
    await expect(
      guard.canActivate(
        buildContext({ userId: 3, role: UserRole.PROFESOR, institutionId: 10 }),
      ),
    ).resolves.toBe(true);
  });

  it('debe rechazar si la institución está inactiva', async () => {
    mockPrisma.institution.findUnique.mockResolvedValue({
      activa: false,
      authVersion: 1,
    });
    await expect(
      guard.canActivate(
        buildContext({
          userId: 4,
          role: UserRole.SECRETARIA,
          institutionId: 10,
        }),
      ),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rechaza epoch anterior y acepta el actual aunque el colegio esté activo', async () => {
    mockPrisma.institution.findUnique.mockResolvedValue({
      activa: true,
      authVersion: 2,
    });
    const actor = { userId: 5, role: UserRole.PROFESOR, institutionId: 10 };
    await expect(guard.canActivate(buildContext(actor))).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(
      guard.canActivate(buildContext({ ...actor, institutionAuthVersion: 1 })),
    ).rejects.toThrow(UnauthorizedException);
    await expect(
      guard.canActivate(buildContext({ ...actor, institutionAuthVersion: 2 })),
    ).resolves.toBe(true);
  });

  it('consulta de nuevo el estado de la institución para cada solicitud', async () => {
    const context = buildContext({
      userId: 5,
      role: UserRole.PROFESOR,
      institutionId: 10,
    });
    mockPrisma.institution.findUnique
      .mockResolvedValueOnce({ activa: true, authVersion: 0 })
      .mockResolvedValueOnce({ activa: false, authVersion: 1 });
    await expect(guard.canActivate(context)).resolves.toBe(true);
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
    expect(mockPrisma.institution.findUnique).toHaveBeenCalledTimes(2);
  });
});
