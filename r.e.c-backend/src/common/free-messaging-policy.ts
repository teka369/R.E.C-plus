import { ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export const FREE_MESSAGING_DISABLED =
  'La mensajería libre está deshabilitada. Consulta la ruta de convivencia de tu institución.';

/** Read only the caller's school. Missing, disabled, or archived means closed. */
export async function readFreeMessagingEnabled(
  db: Pick<Prisma.TransactionClient, 'institution'>,
  school: number,
): Promise<boolean> {
  const row = await db.institution.findFirst({
    where: { id: school, activa: true, deletedAt: null },
    select: { freeMessagingEnabled: true },
  });
  return row?.freeMessagingEnabled === true;
}

/** For writes invoke under the existing shared institution lock. This
 * serializes the check with any update to the policy row. */
export async function requireFreeMessaging(
  db: Pick<Prisma.TransactionClient, 'institution'>,
  school: number,
) {
  if (!(await readFreeMessagingEnabled(db, school)))
    throw new ForbiddenException(FREE_MESSAGING_DISABLED);
}
