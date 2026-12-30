import { Prisma } from '@prisma/client';
import { Actor, resolveInstitutionId } from './tenant';

export function currentSchoolUserScope(actor: Actor): Prisma.UserWhereInput {
  const institutionId = resolveInstitutionId(actor);
  return {
    institutionId,
    institution: {
      activa: true,
      deletedAt: null,
      authVersion: actor.institutionAuthVersion ?? 0,
      users: {
        some: {
          id: actor.userId,
          role: actor.role,
          deletedAt: null,
          authVersion: actor.userAuthVersion ?? 0,
          ...(actor.sessionFamilyId
            ? {
                authSessions: {
                  some: {
                    familyId: actor.sessionFamilyId,
                    revokedAt: null,
                    expiresAt: { gt: new Date() },
                  },
                },
              }
            : {}),
        },
      },
    },
  };
}
