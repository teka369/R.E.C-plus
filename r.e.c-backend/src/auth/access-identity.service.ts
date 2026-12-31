import { Injectable, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UserRole } from '../users/dto/user-role.enum';
import { matchesAuthVersion } from './institution-auth-version';
import { isSessionFamilyId } from './session-family.util';
import { hasValidRoleInstitution } from './role-institution.util';

export type AccessIdentity = {
  userId: number;
  role: UserRole;
  institutionId: number | null;
  institutionAuthVersion?: number;
  userAuthVersion?: number;
  sessionFamilyId?: string;
  // Socket.IO needs to recheck expiry after the initial verification.
  expiresAt?: number;
};

const identitySelect = {
  id: true,
  role: true,
  institutionId: true,
  deletedAt: true,
  authVersion: true,
  institution: { select: { activa: true, authVersion: true } },
} satisfies Prisma.UserSelect;

type CurrentUser = Prisma.UserGetPayload<{ select: typeof identitySelect }>;

function isCurrent(identity: AccessIdentity, user?: CurrentUser | null) {
  return Boolean(
    (identity.sessionFamilyId === undefined ||
      isSessionFamilyId(identity.sessionFamilyId)) &&
    user &&
    !user.deletedAt &&
    hasValidRoleInstitution(user.role, user.institutionId) &&
    user.id === identity.userId &&
    matchesAuthVersion(user.authVersion, identity.userAuthVersion) &&
    String(user.role) === String(identity.role) &&
    user.institutionId === identity.institutionId &&
    (identity.expiresAt === undefined || identity.expiresAt > Date.now()) &&
    (user.institutionId === null
      ? user.role === 'SUPER_ADMIN'
      : user.institution?.activa &&
        matchesAuthVersion(
          user.institution.authVersion,
          identity.institutionAuthVersion,
        )),
  );
}

@Injectable()
export class AccessIdentityService {
  constructor(private readonly prisma: PrismaService) {}

  async assertCurrent(identity: AccessIdentity) {
    if (
      identity.sessionFamilyId !== undefined &&
      !isSessionFamilyId(identity.sessionFamilyId)
    ) {
      throw new UnauthorizedException('Sesión inválida, expirada o revocada');
    }
    const user = await this.prisma.user.findUnique({
      where: {
        id: identity.userId,
        ...(identity.sessionFamilyId === undefined
          ? {}
          : {
              authSessions: {
                some: {
                  familyId: identity.sessionFamilyId,
                  revokedAt: null,
                  expiresAt: { gt: new Date() },
                },
              },
            }),
      },
      select: identitySelect,
    });
    if (!isCurrent(identity, user)) {
      throw new UnauthorizedException('Sesión inválida, expirada o revocada');
    }
  }

  /** One batch per up to 500 distinct users, not a lookup per socket/tab. */
  async currentIdentities(
    identities: AccessIdentity[],
  ): Promise<Set<AccessIdentity>> {
    const ids = [...new Set(identities.map((identity) => identity.userId))];
    const result = new Set<AccessIdentity>();
    const users = new Map<number, CurrentUser>();
    for (let offset = 0; offset < ids.length; offset += 500) {
      for (const user of await this.prisma.user.findMany({
        where: { id: { in: ids.slice(offset, offset + 500) } },
        select: identitySelect,
      }))
        users.set(user.id, user);
    }
    const current = identities.filter((identity) =>
      isCurrent(identity, users.get(identity.userId)),
    );
    // At most one query per 500 *distinct families*, not per device/tab.
    // Include userId in the membership key: a family cannot authorize another user.
    const families = [
      ...new Set(
        current.flatMap((identity) =>
          identity.sessionFamilyId ? [identity.sessionFamilyId] : [],
        ),
      ),
    ];
    const active = new Map<string, Date>();
    for (let offset = 0; offset < families.length; offset += 500) {
      const sessions = await this.prisma.authSession.findMany({
        where: {
          familyId: { in: families.slice(offset, offset + 500) },
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        select: { userId: true, familyId: true, expiresAt: true },
      });
      for (const session of sessions) {
        if (session.familyId)
          active.set(
            `${session.userId}:${session.familyId}`,
            session.expiresAt,
          );
      }
    }
    for (const identity of current) {
      if (
        identity.sessionFamilyId === undefined ||
        (active
          .get(`${identity.userId}:${identity.sessionFamilyId}`)
          ?.getTime() ?? 0) > Date.now()
      ) {
        result.add(identity);
      }
    }
    return result;
  }
}
