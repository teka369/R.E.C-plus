-- Preserve every existing record and its period attribution (including NULL).
-- Never infer a historical period from the currently active offering.
BEGIN;
-- Serialize with writers while installing new constraints.
LOCK TABLE "StudentAcademicRecord" IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "StudentAcademicRecord" r
    JOIN "AcademicOffering" o ON o.id = r."academicOfferingId"
    JOIN "Group" g ON g.id = r."groupId"
    JOIN "Subject" s ON s.id = r."subjectId"
    JOIN "User" u ON u.id = r."studentId"
    JOIN "AcademicPeriod" p ON p.id = o."academicPeriodId"
    WHERE o."groupId" <> r."groupId" OR o."subjectId" <> r."subjectId"
       OR g."institutionId" IS DISTINCT FROM s."institutionId"
       OR g."institutionId" IS DISTINCT FROM p."institutionId"
       OR g."institutionId" IS DISTINCT FROM u."institutionId"
  ) THEN
    RAISE EXCEPTION 'Academic record/offering context inconsistent; inspect affected rows before migration';
  END IF;
END $$;
CREATE UNIQUE INDEX "StudentAcademicRecord_studentId_academicOfferingId_key"
  ON "StudentAcademicRecord" ("studentId", "academicOfferingId");
-- PostgreSQL treats NULL as distinct. Keep the old uniqueness specifically
-- for unknown-period legacy rows rather than merging them into an offering.
CREATE UNIQUE INDEX "StudentAcademicRecord_legacy_context_key"
  ON "StudentAcademicRecord" ("studentId", "groupId", "subjectId")
  WHERE "academicOfferingId" IS NULL;
DROP INDEX "StudentAcademicRecord_studentId_groupId_subjectId_key";
CREATE UNIQUE INDEX "AcademicOffering_id_groupId_subjectId_key"
  ON "AcademicOffering" ("id", "groupId", "subjectId");
ALTER TABLE "StudentAcademicRecord"
  DROP CONSTRAINT "StudentAcademicRecord_academicOfferingId_fkey",
  ADD CONSTRAINT "StudentAcademicRecord_academicOfferingId_fkey"
    FOREIGN KEY ("academicOfferingId", "groupId", "subjectId") REFERENCES "AcademicOffering"("id", "groupId", "subjectId")
    ON DELETE RESTRICT ON UPDATE RESTRICT;
COMMIT;
