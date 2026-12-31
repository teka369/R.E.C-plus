-- Preserve every direct tenant reference even on out-of-band SQL.
BEGIN;
ALTER TABLE "User" DROP CONSTRAINT "User_institutionId_fkey",
  ADD CONSTRAINT "User_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InstitutionGradingPolicy" DROP CONSTRAINT "InstitutionGradingPolicy_institutionId_fkey",
  ADD CONSTRAINT "InstitutionGradingPolicy_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AcademicPeriod" DROP CONSTRAINT "AcademicPeriod_institutionId_fkey",
  ADD CONSTRAINT "AcademicPeriod_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Grade" DROP CONSTRAINT "Grade_institutionId_fkey",
  ADD CONSTRAINT "Grade_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Group" DROP CONSTRAINT "Group_institutionId_fkey",
  ADD CONSTRAINT "Group_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Subject" DROP CONSTRAINT "Subject_institutionId_fkey",
  ADD CONSTRAINT "Subject_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
COMMIT;
