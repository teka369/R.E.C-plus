import {
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { lockInstitution } from '../common/institution-lock';
import { JwtService } from '@nestjs/jwt';
import { MailService } from '../mail/mail.service';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import {
  createPasswordResetToken,
  hashPasswordResetToken,
} from './password-reset-token.util';
import type { StringValue } from 'ms';
import { LoginAttemptsService } from './login-attempts.service';
import {
  hashRefreshToken,
  matchesRefreshToken,
} from './refresh-token-hash.util';
import { isSessionFamilyId, sameSessionFamily } from './session-family.util';
import { lockUserSecurity, revokeUserCredentials } from './user-security-lock';
import { assertNewPassword, verifyPassword } from './password-policy.util';
import { hasValidRoleInstitution } from './role-institution.util';

type AuthInstitution = {
  id: number;
  nombre: string;
  slug: string;
  activa: boolean;
  authVersion: number;
};

type AuthUser = {
  id: number;
  publicId: string;
  nombres: string;
  apellidos: string;
  email: string;
  role: string;
  institutionId: number | null;
  institution: AuthInstitution | null;
  password?: string;
  passwordExact?: boolean;
  deletedAt?: Date | null;
  mustChangePassword?: boolean;
  authVersion: number;
};

type AuthUserView = {
  id: string;
  nombres: string;
  apellidos: string;
  email: string;
  role: string;
  institutionId: number | null;
  institution: Omit<AuthInstitution, 'authVersion'> | null;
  mustChangePassword: boolean;
};

type TokenPayload = {
  sub: number;
  role: string;
  email: string;
  institutionId: number | null;
  institutionAuthVersion?: number;
  userAuthVersion: number;
  sessionFamilyId: string;
  mustChangePassword?: boolean;
};

type RefreshPayload = {
  sub: number;
  type: 'refresh';
  jti: string;
  sessionFamilyId?: string;
};

type DecodedWithExp = {
  exp: number;
};

export type AuthTokensResponse = {
  access_token: string;
  refresh_token: string;
  user: AuthUserView;
};

function isDecodedWithExp(value: unknown): value is DecodedWithExp {
  if (!value || typeof value !== 'object' || !('exp' in value)) {
    return false;
  }
  const candidate = value as { exp?: unknown };
  return typeof candidate.exp === 'number';
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly mail: MailService,
    private readonly loginAttempts: LoginAttemptsService,
    private readonly configService: ConfigService,
  ) {}

  private throwLoginTooManyAttempts(ttlSeconds: number): never {
    const x = Math.max(1, Math.floor(ttlSeconds));
    throw new HttpException(
      `Has superado el número de intentos permitidos. Por favor, espera ${x} segundos antes de realizar una nueva solicitud.`,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  private isInvalidCredentialsError(err: unknown): boolean {
    return (
      err instanceof UnauthorizedException &&
      err.message === 'Credenciales inválidas'
    );
  }

  private getRefreshSecret(): string {
    return process.env.JWT_REFRESH_SECRET ?? process.env.JWT_SECRET ?? '';
  }

  private getRefreshExpiresIn(): string {
    return process.env.JWT_REFRESH_EXPIRES ?? '30d';
  }

  private async issueAccessToken(payload: TokenPayload): Promise<string> {
    return this.jwt.signAsync(payload, {
      issuer: this.configService.get<string>('JWT_ISSUER'),
      audience: this.configService.get<string>('JWT_AUDIENCE'),
      expiresIn: this.configService.get<string>(
        'JWT_EXPIRES',
        '15m',
      ) as StringValue,
    });
  }

  private async createRefreshSession(
    userId: number,
    familyId: string,
  ): Promise<{
    refreshToken: string;
    jti: string;
    expiresAt: Date;
    tokenHash: string;
  }> {
    const jti = randomUUID();
    const refreshToken = await this.jwt.signAsync(
      { sub: userId, type: 'refresh', jti, sessionFamilyId: familyId },
      {
        secret: this.getRefreshSecret(),
        expiresIn: this.getRefreshExpiresIn() as StringValue,
      },
    );

    const decoded: unknown = this.jwt.decode(refreshToken);
    if (!isDecodedWithExp(decoded)) {
      throw new UnauthorizedException('Token de refresh inválido');
    }

    return {
      refreshToken,
      jti,
      expiresAt: new Date(decoded.exp * 1000),
      tokenHash: hashRefreshToken(refreshToken),
    };
  }

  private mapUser(user: AuthUser): AuthUserView {
    return {
      id: user.publicId,
      nombres: user.nombres,
      apellidos: user.apellidos,
      email: user.email,
      role: user.role,
      institutionId: user.institutionId ?? null,
      institution: user.institution
        ? {
            id: user.institution.id,
            nombre: user.institution.nombre,
            slug: user.institution.slug,
            activa: user.institution.activa,
          }
        : null,
      mustChangePassword: user.mustChangePassword === true,
    };
  }

  private async issueTokensForUser(
    user: AuthUser,
    previousSession?: { id: number; familyId: string | null },
  ): Promise<{
    response: AuthTokensResponse;
    sessionId: number;
  }> {
    // Legacy refresh rows acquire a family on first rotation; a new login
    // always receives its own family, independent of other devices.
    const familyId = previousSession?.familyId ?? randomUUID();
    const accessPayload: TokenPayload = {
      sub: user.id,
      role: user.role,
      email: user.email,
      institutionId: user.institutionId ?? null,
      institutionAuthVersion: user.institution?.authVersion,
      userAuthVersion: user.authVersion,
      sessionFamilyId: familyId,
      mustChangePassword: user.mustChangePassword === true,
    };
    const accessToken = await this.issueAccessToken(accessPayload);
    const refreshSession = await this.createRefreshSession(user.id, familyId);

    // Hashing and signing are outside the lock. Check the authenticated
    // snapshot again before writing anything; serialize session issuance
    // with role/password changes and suspension of the user's school.
    const session = await this.prisma.$transaction(
      async (tx) => {
        const [current] = await lockUserSecurity(tx, [user.id]);
        if (
          !current ||
          current.deletedAt ||
          !hasValidRoleInstitution(current.role, current.institutionId) ||
          current.institutionId !== (user.institutionId ?? null) ||
          String(current.role) !== String(user.role) ||
          current.email !== user.email ||
          current.password !== user.password ||
          (current.passwordExact === true) !== (user.passwordExact === true) ||
          current.authVersion !== user.authVersion ||
          (current.mustChangePassword === true) !==
            (user.mustChangePassword === true)
        ) {
          throw new UnauthorizedException(
            'La cuenta cambió; vuelve a iniciar sesión',
          );
        }
        if (current.institutionId !== null) {
          const institution = await lockInstitution(
            tx,
            current.institutionId,
            'shared',
          );
          if (!institution.activa) {
            throw new UnauthorizedException('La institución está inactiva');
          }
          if (institution.authVersion !== user.institution?.authVersion) {
            throw new UnauthorizedException(
              'La institución cambió; vuelve a iniciar sesión',
            );
          }
        }
        const created = await tx.authSession.create({
          data: {
            userId: user.id,
            jti: refreshSession.jti,
            tokenHash: refreshSession.tokenHash,
            familyId,
            expiresAt: refreshSession.expiresAt,
          },
        });

        // Single-use refresh token. If another request or revocation won,
        // roll back the successor instead of leaving a live orphan session.
        if (previousSession) {
          const now = new Date();
          const consumed = await tx.authSession.updateMany({
            where: {
              id: previousSession.id,
              familyId: previousSession.familyId ?? null,
              userId: user.id,
              revokedAt: null,
              expiresAt: { gt: now },
            },
            data: { revokedAt: now, replacedById: created.id },
          });
          if (consumed.count !== 1) {
            throw new UnauthorizedException('Sesión revocada o expirada');
          }
        }
        return created;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );

    return {
      response: {
        access_token: accessToken,
        refresh_token: refreshSession.refreshToken,
        user: this.mapUser(user),
      },
      sessionId: session.id,
    };
  }

  async validateUser(email: string, password: string): Promise<AuthUser> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: {
        institution: {
          select: {
            id: true,
            nombre: true,
            slug: true,
            activa: true,
            authVersion: true,
          },
        },
      },
    });
    if (!user || user.deletedAt)
      throw new UnauthorizedException('Credenciales inválidas');
    // Comparación estricta con hashing (sin compatibilidad texto plano)
    const valid = await verifyPassword(
      password,
      user.password,
      user.passwordExact,
    );
    if (!valid || !hasValidRoleInstitution(user.role, user.institutionId))
      throw new UnauthorizedException('Credenciales inválidas');
    if (user.institution && user.institution.activa === false) {
      throw new UnauthorizedException('La institución está inactiva');
    }
    return user;
  }

  async login(
    email: string,
    password: string,
    tracker: string,
  ): Promise<AuthTokensResponse> {
    const initial = await this.loginAttempts.getCount(tracker);
    if (initial.count >= 5) {
      this.throwLoginTooManyAttempts(initial.ttl);
    }

    try {
      const user = await this.validateUser(email, password);
      await this.loginAttempts.reset(tracker);
      const issued = await this.issueTokensForUser(user);
      return issued.response;
    } catch (err) {
      if (this.isInvalidCredentialsError(err)) {
        const inc = await this.loginAttempts.increment(tracker);
        if (inc.count >= 5) {
          this.throwLoginTooManyAttempts(inc.ttl);
        }
      }
      throw err;
    }
  }

  private async verifyRefreshToken(token: string): Promise<RefreshPayload> {
    let payload: Record<string, unknown>;
    try {
      payload = await this.jwt.verifyAsync<Record<string, unknown>>(token, {
        secret: this.getRefreshSecret(),
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedException('Token de refresh inválido o expirado');
    }
    if (
      !payload ||
      payload.type !== 'refresh' ||
      typeof payload.sub !== 'number' ||
      !Number.isSafeInteger(payload.sub) ||
      payload.sub <= 0 ||
      typeof payload.jti !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        payload.jti,
      ) ||
      (payload.sessionFamilyId !== undefined &&
        !isSessionFamilyId(payload.sessionFamilyId)) ||
      typeof payload.exp !== 'number' ||
      !Number.isSafeInteger(payload.exp) ||
      payload.exp <= Math.floor(Date.now() / 1000)
    ) {
      throw new UnauthorizedException('Token de refresh inválido o expirado');
    }
    return {
      sub: payload.sub,
      type: 'refresh',
      jti: payload.jti,
      sessionFamilyId: payload.sessionFamilyId,
    };
  }

  async refresh(refreshToken: string): Promise<AuthTokensResponse> {
    const payload = await this.verifyRefreshToken(refreshToken);

    const session = await this.prisma.authSession.findUnique({
      where: { jti: payload.jti },
    });
    if (!session) {
      throw new UnauthorizedException('Sesión inválida');
    }
    if (
      session.userId !== payload.sub ||
      !sameSessionFamily(session.familyId, payload.sessionFamilyId)
    ) {
      throw new UnauthorizedException('Sesión inválida');
    }
    if (session.revokedAt) {
      throw new UnauthorizedException('Sesión revocada');
    }
    if (session.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('Sesión expirada');
    }
    const matches = await matchesRefreshToken(refreshToken, session.tokenHash);
    if (!matches) {
      throw new UnauthorizedException('Sesión inválida');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: session.userId },
      include: {
        institution: {
          select: {
            id: true,
            nombre: true,
            slug: true,
            activa: true,
            authVersion: true,
          },
        },
      },
    });
    if (!user || user.deletedAt) {
      throw new UnauthorizedException('Usuario no encontrado');
    }

    if (!hasValidRoleInstitution(user.role, user.institutionId)) {
      throw new UnauthorizedException('Sesión inválida');
    }

    // Bloquear refresh si la institución fue inactivada
    if (user.institution && !user.institution.activa) {
      // Revocar la sesión actual para evitar reintentos
      await this.prisma.authSession.update({
        where: { id: session.id },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('La institución está inactiva');
    }

    const issued = await this.issueTokensForUser(user, {
      id: session.id,
      familyId: session.familyId,
    });

    return issued.response;
  }

  async logout(refreshToken: string): Promise<void> {
    const payload = await this.verifyRefreshToken(refreshToken);
    const session = await this.prisma.authSession.findUnique({
      where: { jti: payload.jti },
      select: { id: true, userId: true, tokenHash: true, familyId: true },
    });
    // A valid signed token for an already removed session is idempotent.
    if (!session) return;
    if (
      session.userId !== payload.sub ||
      !sameSessionFamily(session.familyId, payload.sessionFamilyId) ||
      !(await matchesRefreshToken(refreshToken, session.tokenHash))
    ) {
      throw new UnauthorizedException('Sesión inválida');
    }

    await this.revokeFamily(payload.sub, session.familyId, session.id);
  }

  /** Access-only browser sessions can still close their own verified family. */
  async logoutAccess(
    userId: number,
    familyId: string | undefined,
  ): Promise<boolean> {
    if (!isSessionFamilyId(familyId)) return false; // legacy access cannot identify a device
    await this.revokeFamily(userId, familyId);
    return true;
  }

  private async revokeFamily(
    userId: number,
    familyId: string | null,
    legacyRootId?: number,
  ): Promise<void> {
    // Serialize with issuance: user row before session writes.
    await this.prisma.$transaction(
      async (tx) => {
        const [owner] = await tx.$queryRaw<
          { id: number }[]
        >`SELECT id FROM "User"
          WHERE id = ${userId} FOR NO KEY UPDATE`;
        if (!owner) return;
        if (familyId) {
          // Indexed lookup, no recursive chain scan for new tokens.
          await tx.authSession.updateMany({
            where: { userId, familyId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
          return;
        }
        if (legacyRootId === undefined) return;
        // Legacy tokens still revoke descendants, including the first
        // successor that was assigned a family after this migration.
        await tx.$executeRaw`
          WITH RECURSIVE chain(id, "replacedById") AS (
            SELECT id, "replacedById" FROM "AuthSession"
            WHERE id = ${legacyRootId} AND "userId" = ${userId}
            UNION
            SELECT next.id, next."replacedById"
            FROM "AuthSession" next JOIN chain ON next.id = chain."replacedById"
            WHERE next."userId" = ${userId}
          )
          UPDATE "AuthSession" SET "revokedAt" = NOW(), "updatedAt" = NOW()
          WHERE "userId" = ${userId} AND "revokedAt" IS NULL
            AND id IN (SELECT id FROM chain)`;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  /**
   * Deshabilitado. El código de usuario es un identificador visible, no un secreto.
   * Devolver un token aquí permitía tomar la cuenta sin el correo.
   */
  recoverByCode(): Promise<never> {
    return Promise.reject(
      new BadRequestException(
        'La recuperación por código está deshabilitada. Usa tu correo institucional.',
      ),
    );
  }

  async forgotPassword(email: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    // Responder igual si no existe, si se eliminó o si su correo cambió.
    if (!user || user.deletedAt) return;
    const token = createPasswordResetToken();
    const issued = await this.prisma.$transaction(async (tx) => {
      const [current] = await lockUserSecurity(tx, [user.id]);
      if (!current || current.deletedAt || current.email !== normalizedEmail)
        return false;
      const now = new Date();
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: now },
      });
      await tx.passwordResetToken.create({
        data: {
          userId: user.id,
          token: hashPasswordResetToken(token),
          expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
        },
      });
      return true;
    });
    if (!issued) return;

    const frontendUrl =
      process.env.FRONTEND_URL ||
      (process.env.NODE_ENV !== 'production'
        ? 'http://localhost:3000'
        : undefined);

    if (!frontendUrl) {
      // Log pero no explotar — el usuario no debe recibir 500
      console.error(
        'FRONTEND_URL no está configurada en producción. No se enviará el correo de recuperación.',
      );
      return;
    }

    const resetPageUrl = `${frontendUrl}/reset-password`;
    const rawScheme = process.env.MOBILE_PASSWORD_RESET_SCHEME?.trim();
    const mobileScheme =
      rawScheme && /^[a-z][a-z0-9+.-]*$/i.test(rawScheme)
        ? rawScheme
        : 'recedu';
    const appResetDeepLink = `${mobileScheme}://reset?token=${encodeURIComponent(token)}`;

    try {
      await this.mail.sendPasswordReset(
        user.email,
        resetPageUrl,
        token,
        appResetDeepLink,
      );
    } catch (err) {
      // Loguear el error del servicio de correo pero NO devolver 500
      // al usuario — por seguridad no debemos revelar si el envío falló
      console.error('Error enviando correo de recuperación:', err);
    }
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { token: hashPasswordResetToken(token) },
    });

    if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException(
        'El enlace de restablecimiento es inválido o ha expirado.',
      );
    }

    assertNewPassword(newPassword);
    const hashed = await bcrypt.hash(newPassword, 12);
    await this.prisma.$transaction(async (tx) => {
      const [current] = await lockUserSecurity(tx, [record.userId]);
      const now = new Date();
      if (!current || current.deletedAt) {
        throw new BadRequestException(
          'El enlace de restablecimiento es inválido o ha expirado.',
        );
      }
      assertNewPassword(newPassword, current.codigo);
      const consumed = await tx.passwordResetToken.updateMany({
        where: {
          id: record.id,
          userId: current.id,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });
      if (consumed.count !== 1) {
        throw new BadRequestException(
          'El enlace de restablecimiento es inválido o ha expirado.',
        );
      }
      await tx.user.update({
        where: { id: current.id },
        data: {
          password: hashed,
          passwordExact: true,
          mustChangePassword: false,
          authVersion: { increment: 1 },
        },
      });
      await revokeUserCredentials(tx, current.id, now);
    });
  }
}
