-- No backfill: today's policy cannot establish the applicable historical rule.
ALTER TABLE "AcademicPeriod" ADD COLUMN "closedGradingPolicy" JSONB;
