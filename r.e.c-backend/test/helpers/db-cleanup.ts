import { PrismaClient } from '@prisma/client';
import { assertIntegrationDatabase } from '../integration/assert-integration-database';
import { assertPrismaDisposableConnection } from './assert-prisma-disposable-connection';

export async function cleanTestDb(prisma: PrismaClient) {
  const target = assertIntegrationDatabase();
  // Read identity and truncate on the same transaction/connection. Even a
  // previously constructed client pointing elsewhere cannot bypass the guard.
  await prisma.$transaction(async (tx) => {
    await assertPrismaDisposableConnection(tx, target);
    // AuditLog has no FK to the generated IDs below. Clear synthetic audit
    // entries together with their reused test identities.
    await tx.$executeRaw`TRUNCATE public."AuditLog", public."EvaluationGrade", public."AcademicEvaluation", public."PerformanceTopStudent", public."GradePerformance", public."StudentAcademicRecord", public."RecoveryActivityAttachment", public."RecoveryMessage", public."RecoveryActivity", public."RecoveryRequest", public."RecoverySchedule", public."RecoveryConfig", public."ScheduleEvent", public."ScheduleNote", public."WeeklyScheduleEntry", public."FeedbackImprovement", public."FeedbackStrength", public."Feedback", public."Notification", public."Message", public."Syllabus", public."StudyMaterial", public."TeacherOfferingAssignment", public."TeacherAssignment", public."AcademicOffering", public."GroupSubject", public."StudentGroup", public."GroupInfoLink", public."GroupInfoMetric", public."GroupInfoHighlight", public."GroupInfo", public."Subject", public."Group", public."Grade", public."AcademicPeriod", public."User", public."Institution" RESTART IDENTITY CASCADE`;
  });
}
