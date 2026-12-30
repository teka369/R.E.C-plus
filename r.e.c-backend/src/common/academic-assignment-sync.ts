import { ConflictException } from '@nestjs/common';
import {
  AcademicOffering,
  GroupSubject,
  Prisma,
  TeacherAssignment,
} from '@prisma/client';
import { Actor } from './tenant';

export type AssignmentContext = {
  school: number;
  groupId: number;
  subjectId: number;
  periodId: number | null;
  actor: Actor;
};

type Snapshot = Prisma.InputJsonObject;
export const groupSubjectSnapshot = (row: GroupSubject): Snapshot => ({
  groupId: row.groupId,
  subjectId: row.subjectId,
  academicPeriodId: row.academicPeriodId,
  isActive: row.isActive,
  weeklyHours: row.weeklyHours,
});
export const offeringSnapshot = (row: AcademicOffering): Snapshot => ({
  groupId: row.groupId,
  subjectId: row.subjectId,
  academicPeriodId: row.academicPeriodId,
  groupSubjectId: row.groupSubjectId,
  isActive: row.isActive,
  deletedAt: row.deletedAt?.toISOString() ?? null,
});
export const teacherAssignmentSnapshot = (
  row: TeacherAssignment,
): Snapshot => ({
  teacherId: row.teacherId,
  groupId: row.groupId,
  subjectId: row.subjectId,
  academicOfferingId: row.academicOfferingId,
});

export const assignmentAudit = (
  ctx: AssignmentContext,
  tableName: string,
  id: number,
  before: Snapshot | null,
  after: Snapshot | null,
): Prisma.AuditLogCreateManyInput => ({
  userId: ctx.actor.userId,
  institutionId: ctx.school,
  tableName,
  recordId: String(id),
  action: before ? (after ? 'UPDATE' : 'DELETE') : 'CREATE',
  oldValues: before ?? Prisma.DbNull,
  newValues: after ?? Prisma.DbNull,
});

/** Caller holds the school management lock and has checked group/subject
 * ownership. No period means configuration only; never pick another school's.
 * Explicit subject assignment may revive the pair, teacher assignment may not
 * silently reactivate a previously removed curriculum/offer.
 */
export async function ensureAcademicCurriculum(
  tx: Prisma.TransactionClient,
  ctx: AssignmentContext,
  reactivate: boolean,
) {
  const key = { groupId: ctx.groupId, subjectId: ctx.subjectId };
  const before = await tx.groupSubject.findUnique({
    where: { groupId_subjectId: key },
  });
  if (before && !before.isActive && !reactivate)
    throw new ConflictException(
      'La materia fue retirada del grupo. Vuelve a asignarla antes de asignar docentes.',
    );
  const link =
    before && before.isActive && before.academicPeriodId === ctx.periodId
      ? before
      : before
        ? await tx.groupSubject.update({
            where: { id: before.id },
            data: { isActive: true, academicPeriodId: ctx.periodId },
          })
        : await tx.groupSubject.create({
            data: { ...key, isActive: true, academicPeriodId: ctx.periodId },
          });
  if (link !== before)
    await tx.auditLog.create({
      data: assignmentAudit(
        ctx,
        'GroupSubject',
        link.id,
        before ? groupSubjectSnapshot(before) : null,
        groupSubjectSnapshot(link),
      ),
    });
  if (ctx.periodId == null) return { link, offering: null };
  const offeringKey = { ...key, academicPeriodId: ctx.periodId };
  const old = await tx.academicOffering.findUnique({
    where: { groupId_subjectId_academicPeriodId: offeringKey },
  });
  if (old && (!old.isActive || old.deletedAt) && !reactivate)
    throw new ConflictException(
      'La oferta de esta materia está desactivada. Vuelve a asignar la materia.',
    );
  const offering =
    old && old.isActive && !old.deletedAt && old.groupSubjectId === link.id
      ? old
      : old
        ? await tx.academicOffering.update({
            where: { id: old.id },
            data: { groupSubjectId: link.id, isActive: true, deletedAt: null },
          })
        : await tx.academicOffering.create({
            data: { ...offeringKey, groupSubjectId: link.id, isActive: true },
          });
  if (offering !== old)
    await tx.auditLog.create({
      data: assignmentAudit(
        ctx,
        'AcademicOffering',
        offering.id,
        old ? offeringSnapshot(old) : null,
        offeringSnapshot(offering),
      ),
    });
  return { link, offering };
}

/** Current mappings are synchronized in batches; closed-period mirrors
 * remain as historical provenance, not an operational grant.
 */
export async function syncAcademicTeachers(
  tx: Prisma.TransactionClient,
  ctx: AssignmentContext,
  offeringId: number | null,
) {
  const assignments = await tx.teacherAssignment.findMany({
    where: {
      groupId: ctx.groupId,
      subjectId: ctx.subjectId,
      teacher: { institutionId: ctx.school, role: 'PROFESOR', deletedAt: null },
    },
  });
  const changes = assignments.filter(
    (a) => a.academicOfferingId !== offeringId,
  );
  const audits: Prisma.AuditLogCreateManyInput[] = [];
  if (changes.length) {
    await tx.teacherAssignment.updateMany({
      where: { id: { in: changes.map((a) => a.id) } },
      data: { academicOfferingId: offeringId },
    });
    audits.push(
      ...changes.map((a) =>
        assignmentAudit(
          ctx,
          'TeacherAssignment',
          a.id,
          teacherAssignmentSnapshot(a),
          teacherAssignmentSnapshot({ ...a, academicOfferingId: offeringId }),
        ),
      ),
    );
  }
  if (offeringId != null && assignments.length) {
    const created = await tx.teacherOfferingAssignment.createManyAndReturn({
      data: assignments.map((a) => ({
        teacherId: a.teacherId,
        academicOfferingId: offeringId,
      })),
      skipDuplicates: true,
    });
    audits.push(
      ...created.map((a) =>
        assignmentAudit(ctx, 'TeacherOfferingAssignment', a.id, null, {
          teacherId: a.teacherId,
          academicOfferingId: a.academicOfferingId,
        }),
      ),
    );
  }
  if (audits.length) await tx.auditLog.createMany({ data: audits });
}

export async function revokeAcademicTeacherMirrors(
  tx: Prisma.TransactionClient,
  ctx: AssignmentContext,
  teacherId?: number,
) {
  const where: Prisma.TeacherOfferingAssignmentWhereInput = {
    ...(teacherId !== undefined ? { teacherId } : {}),
    academicOffering: {
      groupId: ctx.groupId,
      subjectId: ctx.subjectId,
      academicPeriod: { estado: { not: 'CLOSED' } },
    },
  };
  const rows = await tx.teacherOfferingAssignment.findMany({
    where,
    select: { id: true, teacherId: true, academicOfferingId: true },
  });
  if (!rows.length) return;
  await tx.teacherOfferingAssignment.deleteMany({
    where: { id: { in: rows.map((a) => a.id) } },
  });
  await tx.auditLog.createMany({
    data: rows.map((a) =>
      assignmentAudit(
        ctx,
        'TeacherOfferingAssignment',
        a.id,
        { teacherId: a.teacherId, academicOfferingId: a.academicOfferingId },
        null,
      ),
    ),
  });
}
