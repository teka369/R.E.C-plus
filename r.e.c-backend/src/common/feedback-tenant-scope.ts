import { Prisma } from '@prisma/client';

/** Observations are historical records. Keep retired same-school subjects
 * and archived participants; the optional subject denotes general feedback. */
export function feedbackTenantWhere(school: number): Prisma.FeedbackWhereInput {
  return {
    group: { institutionId: school, grade: { institutionId: school } },
    student: { institutionId: school },
    teacher: { institutionId: school },
    OR: [{ subjectId: null }, { subject: { institutionId: school } }],
  };
}
