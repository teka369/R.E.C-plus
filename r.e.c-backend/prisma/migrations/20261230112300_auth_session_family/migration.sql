-- Additive: legacy refresh rows remain NULL until their next rotation.
-- New login and each successor share a signed, immutable family ID.
ALTER TABLE "AuthSession" ADD COLUMN "familyId" UUID;
CREATE INDEX "AuthSession_familyId_userId_revokedAt_expiresAt_idx"
  ON "AuthSession" ("familyId", "userId", "revokedAt", "expiresAt");
