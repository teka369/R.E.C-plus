import { Prisma } from '@prisma/client';
import { UserRole } from '../users/dto/user-role.enum';

export type LockedUserSecurity = {
  id: number;
  publicId: string;
  institutionId: number | null;
  role: UserRole;
  email: string;
  codigo: string;
  password: string;
  passwordExact: boolean;
  deletedAt: Date | null;
  mustChangePassword: boolean;
  authVersion: number;
};

/** Every credential mutation/issuance serializes on the same user row.
 * Lock multiple users in ID order to avoid actor/target deadlocks.
 */
export async function lockUserSecurity(
  tx: Prisma.TransactionClient,
  ids: number[],
): Promise<LockedUserSecurity[]> {
  const ordered = [...new Set(ids)].sort((a, b) => a - b);
  return tx.$queryRaw<LockedUserSecurity[]>`
    SELECT id, "publicId", "institutionId", role, email, codigo, password, "passwordExact",
           "deletedAt", "mustChangePassword", "authVersion"
    FROM "User" WHERE id IN (${Prisma.join(ordered)}) ORDER BY id FOR NO KEY UPDATE`;
}

/** Must be called with the user locked, in the same transaction as the
 * authVersion increment. A pending reset link is also an access credential.
 */
export async function revokeUserCredentials(
  tx: Prisma.TransactionClient,
  userId: number,
  now = new Date(),
) {
  await tx.authSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: now },
  });
  await tx.passwordResetToken.updateMany({
    where: { userId, usedAt: null },
    data: { usedAt: now },
  });
}
