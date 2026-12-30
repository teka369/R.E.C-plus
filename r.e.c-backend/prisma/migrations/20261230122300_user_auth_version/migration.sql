-- Legacy JWTs without a user epoch are accepted only at epoch zero.
ALTER TABLE "User" ADD COLUMN "authVersion" INTEGER NOT NULL DEFAULT 0;
