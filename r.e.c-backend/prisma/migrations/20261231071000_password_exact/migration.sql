-- Preserve the legacy verifier contract for every already stored hash.
-- All application credential writes set passwordExact=true explicitly.
ALTER TABLE "User" ADD COLUMN "passwordExact" BOOLEAN NOT NULL DEFAULT false;
