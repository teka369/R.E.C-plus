-- Monotonic tenant authorization epoch. Do not use updatedAt: ordinary
-- school edits must not revoke access.
ALTER TABLE "Institution" ADD COLUMN "authVersion" INTEGER NOT NULL DEFAULT 0;
-- Previously suspended schools must not restore legacy tokens on activation.
UPDATE "Institution" SET "authVersion" = 1 WHERE NOT activa;
