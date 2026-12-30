import { ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { UserRole } from '../users/dto/user-role.enum';
import { Actor, resolveInstitutionId } from './tenant';

/** Undefined means school-wide (secretaría) or all subjects in this one
 * directed group. Otherwise only the subjects with an actual assignment.
 */
export async function academicSubjectScope(
  db: Pick<Prisma.TransactionClient, 'group' | 'teacherAssignment'>,
  actor: Actor,
  groupId: number,
): Promise<number[] | undefined> {
  const school = resolveInstitutionId(actor);
  if (actor.role === UserRole.SECRETARIA) {
    const group = await db.group.findFirst({
      where: { id: groupId, institutionId: school },
      select: { id: true },
    });
    if (!group) throw new ForbiddenException('No autorizado para este grupo');
    return undefined;
  }
  if (actor.role !== UserRole.PROFESOR)
    throw new ForbiddenException(
      'No autorizado para consultar gestión académica',
    );
  const directed = await db.group.findFirst({
    where: { id: groupId, institutionId: school, directorId: actor.userId },
    select: { id: true },
  });
  if (directed) return undefined;
  const assignments = await db.teacherAssignment.findMany({
    where: {
      teacherId: actor.userId,
      groupId,
      group: { institutionId: school },
      subject: { institutionId: school, deletedAt: null },
    },
    select: { subjectId: true },
    distinct: ['subjectId'],
  });
  if (!assignments.length)
    throw new ForbiddenException('No autorizado para este grupo');
  return assignments.map((a) => a.subjectId);
}
