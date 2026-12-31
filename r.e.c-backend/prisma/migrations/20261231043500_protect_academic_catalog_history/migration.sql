-- Academic configuration is not a disposable owner of school history.
-- Keep all existing rows and enforce protection also outside the application.
-- The DDL is atomic: no intermediate state without FK protection.
BEGIN;
CREATE INDEX "Group_gradeId_idx" ON "Group"("gradeId");
ALTER TABLE "Group"
  DROP CONSTRAINT "Group_gradeId_fkey",
  ADD CONSTRAINT "Group_gradeId_fkey" FOREIGN KEY ("gradeId")
    REFERENCES "Grade"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AcademicOffering"
  DROP CONSTRAINT "AcademicOffering_groupId_fkey",
  ADD CONSTRAINT "AcademicOffering_groupId_fkey" FOREIGN KEY ("groupId")
    REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Feedback"
  DROP CONSTRAINT "Feedback_groupId_fkey",
  ADD CONSTRAINT "Feedback_groupId_fkey" FOREIGN KEY ("groupId")
    REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GradePerformance"
  DROP CONSTRAINT "GradePerformance_groupId_fkey",
  ADD CONSTRAINT "GradePerformance_groupId_fkey" FOREIGN KEY ("groupId")
    REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GroupInfo"
  DROP CONSTRAINT "GroupInfo_groupId_fkey",
  ADD CONSTRAINT "GroupInfo_groupId_fkey" FOREIGN KEY ("groupId")
    REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GroupSubject"
  DROP CONSTRAINT "GroupSubject_groupId_fkey",
  ADD CONSTRAINT "GroupSubject_groupId_fkey" FOREIGN KEY ("groupId")
    REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RecoveryRequest"
  DROP CONSTRAINT "RecoveryRequest_groupId_fkey",
  ADD CONSTRAINT "RecoveryRequest_groupId_fkey" FOREIGN KEY ("groupId")
    REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ScheduleEvent"
  DROP CONSTRAINT "ScheduleEvent_groupId_fkey",
  ADD CONSTRAINT "ScheduleEvent_groupId_fkey" FOREIGN KEY ("groupId")
    REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ScheduleNote"
  DROP CONSTRAINT "ScheduleNote_groupId_fkey",
  ADD CONSTRAINT "ScheduleNote_groupId_fkey" FOREIGN KEY ("groupId")
    REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StudentAcademicRecord"
  DROP CONSTRAINT "StudentAcademicRecord_groupId_fkey",
  ADD CONSTRAINT "StudentAcademicRecord_groupId_fkey" FOREIGN KEY ("groupId")
    REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StudentGroup"
  DROP CONSTRAINT "StudentGroup_groupId_fkey",
  ADD CONSTRAINT "StudentGroup_groupId_fkey" FOREIGN KEY ("groupId")
    REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StudyMaterial"
  DROP CONSTRAINT "StudyMaterial_groupId_fkey",
  ADD CONSTRAINT "StudyMaterial_groupId_fkey" FOREIGN KEY ("groupId")
    REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Syllabus"
  DROP CONSTRAINT "Syllabus_groupId_fkey",
  ADD CONSTRAINT "Syllabus_groupId_fkey" FOREIGN KEY ("groupId")
    REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TeacherAssignment"
  DROP CONSTRAINT "TeacherAssignment_groupId_fkey",
  ADD CONSTRAINT "TeacherAssignment_groupId_fkey" FOREIGN KEY ("groupId")
    REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WeeklyScheduleEntry"
  DROP CONSTRAINT "WeeklyScheduleEntry_groupId_fkey",
  ADD CONSTRAINT "WeeklyScheduleEntry_groupId_fkey" FOREIGN KEY ("groupId")
    REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
COMMIT;
