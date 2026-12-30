import { Injectable, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UserRole } from '../users/dto/user-role.enum';
import { matchesInstitutionAuthVersion } from './institution-auth-version';

export type AccessIdentity = {
  userId: number;
  role: UserRole;
  institutionId: number | null;
  institutionAuthVersion?: number;
  // Socket.IO needs to recheck expiry after the initial verification.
  expiresAt?: number;
};

const identitySelect = {
  id: true,
  role: true,
  institutionId: true,
  deletedAt: true,
  institution: { select: { activa: true, authVersion: true } },
} satisfies Prisma.UserSelect;

type CurrentUser = Prisma.UserGetPayload<{ select: typeof identitySelect }>;

function isCurrent(identity: AccessIdentity, user?: CurrentUser | null) {
  return Boolean(
    user &&
    !user.deletedAt &&
    user.id === identity.userId &&
    String(user.role) === String(identity.role) &&
    user.institutionId === identity.institutionId &&
    (identity.expiresAt === undefined || identity.expiresAt > Date.now()) &&
    (user.institutionId === null
      ? user.role === 'SUPER_ADMIN'
      : user.institution?.activa &&
        matchesInstitutionAuthVersion(
          user.institution.authVersion,
          identity.institutionAuthVersion,
        )),
  );
}

@Injectable()
export class AccessIdentityService {
  constructor(private readonly prisma: PrismaService) {}

  async assertCurrent(identity: AccessIdentity) {
    const user = await this.prisma.user.findUnique({
      where: { id: identity.userId },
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
    for (const identity of identities) {
      if (isCurrent(identity, users.get(identity.userId))) result.add(identity);
    }
    return result;
  }
}
