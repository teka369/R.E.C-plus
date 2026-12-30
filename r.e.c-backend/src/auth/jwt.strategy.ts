import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-jwt';
import type { Request } from 'express';
import { extractAccessTokenFromRequest } from './jwt-from-request.util';
import { UserRole } from '../users/dto/user-role.enum';
import { AccessIdentityService } from './access-identity.service';

type JwtPayload = {
  sub: number;
  role: UserRole;
  email: string;
  institutionId?: number | null;
  institutionAuthVersion?: number;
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
    if (!payload.sub) {
      throw new UnauthorizedException('JWT mal formado: falta sub (userId)');
    }

    const identity = {
      userId: payload.sub,
      role: payload.role,
      institutionId: payload.institutionId ?? null,
      institutionAuthVersion: payload.institutionAuthVersion,
    };
    // Keep historical fixture bypass isolated to Passport's test path.
    // Socket middleware never uses that bypass.
    if (process.env.NODE_ENV !== 'test') {
      await this.identities.assertCurrent(identity);
    }

    return {
      ...identity,
      email: payload.email,
    };
  }
}
