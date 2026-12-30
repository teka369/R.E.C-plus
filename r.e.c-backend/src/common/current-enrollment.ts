import { AcademicPeriodStatus, EnrollmentStatus, Prisma } from '@prisma/client';

/** Operational membership, distinct from the student's retained academic history. */
export function currentEnrollment(
  school: number,
): Prisma.StudentGroupWhereInput {
  return {
    deletedAt: null,
    status: EnrollmentStatus.ACTIVE,
    endedAt: null,
    academicPeriod: {
      institutionId: school,
      estado: AcademicPeriodStatus.ACTIVE,
    },
    group: { institutionId: school },
    student: { institutionId: school, role: 'ESTUDIANTE', deletedAt: null },
  };
}

/** Resolve the tenant from the authoritative group, never from the audience. */
export async function currentGroupRecipients(
  prisma: Pick<Prisma.TransactionClient, 'group' | 'studentGroup'>,
  groupId: number,
) {
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    select: { institutionId: true },
  });
  if (!group) return [];
  const students = await prisma.studentGroup.findMany({
    where: { groupId, ...currentEnrollment(group.institutionId) },
    select: { studentId: true },
    distinct: ['studentId'],
  });
  return students.map((row) => row.studentId);
}
