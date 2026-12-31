-- The legacy writers supplied MAX(id)+1 manually even after the sequences
-- were introduced. Preserve all rows and never move either sequence back.
-- Quiesce old settings writers before running this and starting the new API.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE "RecoveryConfig", "RecoverySchedule" IN SHARE ROW EXCLUSIVE MODE;
DO $$
DECLARE
  next_config bigint;
  next_schedule bigint;
BEGIN
  SELECT GREATEST(COALESCE(max(id)::bigint + 1, 1),
    (SELECT last_value + CASE WHEN is_called THEN 1 ELSE 0 END FROM recoveryconfig_id_seq))
    INTO next_config FROM "RecoveryConfig";
  SELECT GREATEST(COALESCE(max(id)::bigint + 1, 1),
    (SELECT last_value + CASE WHEN is_called THEN 1 ELSE 0 END FROM recoveryschedule_id_seq))
    INTO next_schedule FROM "RecoverySchedule";
  EXECUTE format('ALTER SEQUENCE recoveryconfig_id_seq RESTART WITH %s', next_config);
  EXECUTE format('ALTER SEQUENCE recoveryschedule_id_seq RESTART WITH %s', next_schedule);
END $$;
COMMIT;
