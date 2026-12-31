import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-jwt';
import type { Request } from 'express';
import { extractAccessTokenFromRequest } from './jwt-from-request.util';
import { UserRole } from '../users/dto/user-role.enum';
import { AccessIdentityService } from './access-identity.service';
import { isSessionFamilyId } from './session-family.util';
import { hasValidRoleInstitution } from './role-institution.util';

type JwtPayload = {
  sub: number;
  role: UserRole;
  email: string;
  institutionId?: number | null;
  institutionAuthVersion?: number;
  userAuthVersion?: number;
  sessionFamilyId?: string;
  exp?: number;
  type?: string;
};

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly identities: AccessIdentityService,
  ) {
    const secret = configService.get<string>('JWT_SECRET');
    if (!secret) {
      throw new Error('JWT_SECRET no está definido');
    }
    const jwtExtractor = (req?: Request): string | null =>
      extractAccessTokenFromRequest(req);

    super({
      jwtFromRequest: jwtExtractor,
      ignoreExpiration: false,
      secretOrKey: secret,
      algorithms: ['HS256'],
      issuer: configService.get<string>('JWT_ISSUER'),
      audience: configService.get<string>('JWT_AUDIENCE'),
    });
  }

  async validate(payload: JwtPayload) {
    if (
      !Number.isSafeInteger(payload.sub) ||
      payload.sub <= 0 ||
      !Object.values(UserRole).includes(payload.role) ||
      !hasValidRoleInstitution(payload.role, payload.institutionId ?? null) ||
      typeof payload.exp !== 'number' ||
      !Number.isFinite(payload.exp) ||
      payload.type === 'refresh' ||
      (payload.sessionFamilyId !== undefined &&
        !isSessionFamilyId(payload.sessionFamilyId))
    ) {
      throw new UnauthorizedException('Token de acceso inválido');
    }

    const identity = {
      userId: payload.sub,
      role: payload.role,
      institutionId: payload.institutionId ?? null,
      institutionAuthVersion: payload.institutionAuthVersion,
      userAuthVersion: payload.userAuthVersion,
      sessionFamilyId: payload.sessionFamilyId,
      expiresAt: payload.exp * 1000,
    };
    // Historical manually signed fixture tokens have no family. All real
    // issued tokens are checked even in test mode; Socket.IO never bypasses.
    if (
      process.env.NODE_ENV !== 'test' ||
      identity.sessionFamilyId !== undefined
    ) {
      await this.identities.assertCurrent(identity);
    }

    return {
      ...identity,
      email: payload.email,
    };
  }
}
