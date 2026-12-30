-- Support group/subject-first curriculum joins, school load summaries and
-- assignment reconciliation. Retain the existing teacher-first unique key.
-- Standalone statement: PostgreSQL concurrent index creation must not be
-- wrapped in a transaction. On failure verify indisvalid/indisready before
-- resolving/retrying; do not silently accept an invalid pre-existing index.
CREATE INDEX CONCURRENTLY "TeacherAssignment_groupId_subjectId_teacherId_idx"
ON "TeacherAssignment" ("groupId", "subjectId", "teacherId");
