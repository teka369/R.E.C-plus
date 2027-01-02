-- Existing and new institutions are closed by default; no message data is changed.
ALTER TABLE "Institution" ADD COLUMN "freeMessagingEnabled" BOOLEAN NOT NULL DEFAULT false;
