import {
  assertDisposableFlag,
  assertSameDatabaseTarget,
  parseDisposableDatabaseUrl,
  type DisposableDatabaseTarget,
} from '../helpers/disposable-database';
import { assertOptionalDisposableRedis } from '../helpers/disposable-redis';
import { withCiPostgresService } from '../helpers/ci-postgres-service';

type E2eUrls = { databaseUrl?: string; directUrl?: string };

export function assertE2eDatabase(
  input?: string | E2eUrls,
  directUrl?: string,
): DisposableDatabaseTarget {
  assertDisposableFlag();
  assertOptionalDisposableRedis();
  const runtimeValue =
    (typeof input === 'string' ? input : input?.databaseUrl) ??
    process.env.DATABASE_URL;
  const directValue =
    (typeof input === 'object' ? input.directUrl : directUrl) ??
    process.env.DATABASE_DIRECT_URL;
  const runtime = parseDisposableDatabaseUrl(
    runtimeValue,
    'DATABASE_URL',
    'e2e',
  );
  const direct = parseDisposableDatabaseUrl(
    directValue,
    'DATABASE_DIRECT_URL',
    'e2e',
  );
  assertSameDatabaseTarget(
    runtime,
    direct,
    'DATABASE_URL y DATABASE_DIRECT_URL',
  );
  return withCiPostgresService(runtime);
}
