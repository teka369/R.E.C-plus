import type { PrismaClient } from '@prisma/client';

/** Each group has exactly one kind of direct dependent, including inactive
 * records. This isolates every FK/guard rather than one relation masking another. */
export async function seedCatalogDependencies(
  prisma: PrismaClient,
  ctx: {
    institutionId: number;
    gradeId: number;
    periodId: number;
    subjectId: number;
    studentId: number;
    teacherId: number;
  },
) {
  const { institutionId, gradeId, periodId, subjectId, studentId, teacherId } =
    ctx;
  const past = new Date('2026-02-01T12:00:00Z');
  const make = async (
    table: string,
    child: (groupId: number) => Promise<unknown>,
  ) => {
    const group = await prisma.group.create({
      data: { institutionId, gradeId, nombre: 'Historial ' + table },
    });
    await child(group.id);
    return { table, groupId: group.id };
  };
  return Promise.all([
    make('GradePerformance', (groupId) =>
      prisma.gradePerformance.create({
        data: { groupId, academicPeriodId: periodId, promedioGeneral: 4.1 },
      }),
    ),
    make('StudentAcademicRecord', (groupId) =>
      prisma.studentAcademicRecord.create({
        data: { groupId, subjectId, studentId, notaFinal: 4.2 },
      }),
    ),
    make('StudentGroup', (groupId) =>
      prisma.studentGroup.create({
        data: {
          groupId,
          studentId,
          academicPeriodId: periodId,
          status: 'WITHDRAWN',
          endedAt: past,
          deletedAt: past,
        },
      }),
    ),
    make('GroupSubject', (groupId) =>
      prisma.groupSubject.create({
        data: { groupId, subjectId, isActive: false },
      }),
    ),
    make('AcademicOffering', (groupId) =>
      prisma.academicOffering.create({
        data: {
          groupId,
          subjectId,
          academicPeriodId: periodId,
          isActive: false,
          deletedAt: past,
        },
      }),
    ),
    make('TeacherAssignment', (groupId) =>
      prisma.teacherAssignment.create({
        data: { groupId, teacherId, subjectId },
      }),
    ),
    make('StudyMaterial', (groupId) =>
      prisma.studyMaterial.create({
        data: {
          groupId,
          teacherId,
          subjectId,
          title: 'Material archivado',
          deletedAt: past,
        },
      }),
    ),
    make('Syllabus', (groupId) =>
      prisma.syllabus.create({
        data: {
          groupId,
          teacherId,
          subjectId,
          title: 'Temario archivado',
          status: 'ARCHIVADO',
        },
      }),
    ),
    make('GroupInfo', (groupId) =>
      prisma.groupInfo.create({
        data: { groupId, summary: 'Registro histórico' },
      }),
    ),
    make('Feedback', (groupId) =>
      prisma.feedback.create({
        data: {
          groupId,
          teacherId,
          studentId,
          subjectId,
          title: 'Observación',
          content: 'Registro',
        },
      }),
    ),
    make('WeeklyScheduleEntry', (groupId) =>
      prisma.weeklyScheduleEntry.create({
        data: {
          groupId,
          teacherId,
          subjectId,
          dayOfWeek: 1,
          startMinutes: 480,
          endMinutes: 540,
          deletedAt: past,
        },
      }),
    ),
    make('ScheduleNote', (groupId) =>
      prisma.scheduleNote.create({
        data: {
          groupId,
          teacherId,
          content: 'Nota archivada',
          deletedAt: past,
        },
      }),
    ),
    make('ScheduleEvent', (groupId) =>
      prisma.scheduleEvent.create({
        data: {
          groupId,
          teacherId,
          title: 'Evento archivado',
          startAt: past,
          endAt: new Date(past.getTime() + 3600000),
          deletedAt: past,
        },
      }),
    ),
    make('RecoveryRequest', (groupId) =>
      prisma.recoveryRequest.create({
        data: {
          groupId,
          teacherId,
          studentId,
          subjectId,
          reason: 'Recuperación archivada',
          deletedAt: past,
        },
      }),
    ),
  ]);
}
