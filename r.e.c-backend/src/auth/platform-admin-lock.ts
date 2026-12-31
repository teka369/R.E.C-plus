import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { Actor } from '../common/tenant';
import { UserRole } from '../users/dto/user-role.enum';
import { lockUserSecurity } from './user-security-lock';
import { matchesAuthVersion } from './institution-auth-version';

/** Only the unscoped platform identity may alter school lifecycle. Recheck
 * under the same user lock used by credential mutation, before the school lock. */
export function assertGlobalPlatformIdentity(actor: Actor) {
  if (actor.role !== UserRole.SUPER_ADMIN || actor.institutionId != null)
    throw new ForbiddenException('Se requiere un administrador de plataforma');
}

export async function lockPlatformAdministrator(
  tx: Prisma.TransactionClient,
  actor: Actor,
  relatedUserIds: number[] = [],
) {
  assertGlobalPlatformIdentity(actor);
  const users = await lockUserSecurity(tx, [actor.userId, ...relatedUserIds]);
  const user = users.find((row) => row.id === actor.userId);
  if (
    !user ||
    user.deletedAt ||
    user.role !== UserRole.SUPER_ADMIN ||
    user.institutionId !== null ||
    user.mustChangePassword ||
    !matchesAuthVersion(user.authVersion, actor.userAuthVersion) ||
    !actor.sessionFamilyId ||
    !(await tx.authSession.findFirst({
      where: {
        userId: actor.userId,
        familyId: actor.sessionFamilyId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    }))
  )
    throw new UnauthorizedException(
      'La cuenta o sesión cambió; vuelve a iniciar sesión',
    );
  return users;
}
