import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '../../users/dto/user-role.enum';
import { AppLoggerService } from '../../logger/logger.service';
import { PrismaService } from '../../prisma/prisma.service';
import type { Request } from 'express';
import { matchesInstitutionAuthVersion } from '../../auth/institution-auth-version';
import { extractAccessTokenFromRequest } from '../../auth/jwt-from-request.util';
import { hasValidRoleInstitution } from '../../auth/role-institution.util';

type Actor = {
  userId: number;
  role: UserRole;
  institutionId?: number | null;
  institutionAuthVersion?: number;
};

type RequestWithActor = {
  user?: Actor;
  params?: Record<string, unknown>;
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
  headers?: Request['headers'];
  url?: string;
  method?: string;
};

@Injectable()
export class TenantBoundaryGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly logger: AppLoggerService,
    private readonly prisma: PrismaService,
  ) {}
  private parseInstitutionId(value: unknown): number | null {
    if (value === undefined || value === null || value === '') {
      return null;
    }

    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === 'string') {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    }

    return null;
  }

  private collectRequestedInstitutionIds(request: RequestWithActor): number[] {
    const candidates = [
      request.params?.institutionId,
      request.query?.institutionId,
      request.body?.institutionId,
      request.headers?.['x-institution-id'],
    ];

    return candidates
      .map((value) => this.parseInstitutionId(value))
      .filter((value): value is number => value !== null);
  }

  private resolveActor(request: RequestWithActor): Actor | undefined {
    if (request.user) return request.user;

    // El guard global se ejecuta ANTES que JwtAuthGuard (route-level),
    // por lo que request.user aún no está poblado. Extraemos el actor
    // directamente del JWT para que el guard funcione como APP_GUARD.
    try {
      // Usar el mismo origen y precedencia que Passport (cookie o Bearer).
      const token = extractAccessTokenFromRequest({
        headers: request.headers ?? {},
      });
      if (!token) return undefined;
      const payload = this.jwtService.verify<{
        sub: number;
        role: UserRole;
        institutionId?: number | null;
        institutionAuthVersion?: number;
      }>(token);
      return {
        userId: payload.sub,
        role: payload.role,
        institutionId: payload.institutionId ?? null,
        institutionAuthVersion: payload.institutionAuthVersion,
      };
    } catch {
      return undefined;
    }
  }

  // Fresh primary-key lookup; no cached authorization state.
  private async assertInstitutionAccess(actor: Actor, institutionId: number) {
    const inst = await this.prisma.institution.findUnique({
      where: { id: institutionId },
      select: { activa: true, authVersion: true },
    });
    if (!inst?.activa) {
      throw new UnauthorizedException(
        'La institución ha sido desactivada. Tu sesión ha finalizado.',
      );
    }
    if (
      !matchesInstitutionAuthVersion(
        inst.authVersion,
        actor.institutionAuthVersion,
      )
    ) {
      throw new UnauthorizedException('Sesión institucional revocada');
    }
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithActor>();
    const actor = this.resolveActor(request);

    // Endpoints publicos o sin autenticacion no se bloquean aqui
    if (!actor) {
      return true;
    }

    // This global guard runs before the route JWT strategy. Reject malformed
    // identity scope here as authentication failure, not a cross-tenant 403.
    const institutionId = actor.institutionId ?? null;
    if (!hasValidRoleInstitution(actor.role, institutionId))
      throw new UnauthorizedException('Sesión inválida');
    if (institutionId === null) return true;

    await this.assertInstitutionAccess(actor, institutionId);

    const requestedInstitutionIds =
      this.collectRequestedInstitutionIds(request);
    const hasCrossTenantTarget = requestedInstitutionIds.some(
      (requestedInstitutionId) => requestedInstitutionId !== institutionId,
    );

    if (hasCrossTenantTarget) {
      // Logging de seguridad: registrar intentos de acceso cross-tenant
      this.logger.logTenantViolation({
        event: 'CROSS_TENANT_ACCESS_ATTEMPT',
        actorUserId: actor.userId,
        actorInstitutionId: actor.institutionId,
        requestedInstitutionIds,
        endpoint: request.url || 'unknown',
        method: request.method || 'unknown',
      });
      throw new ForbiddenException('Cross-institution access denied');
    }

    return true;
  }
}
