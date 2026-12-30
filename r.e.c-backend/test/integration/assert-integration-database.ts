import {
  assertDisposableFlag,
  assertSameDatabaseTarget,
  parseDisposableDatabaseUrl,
  type DisposableDatabaseTarget,
} from '../helpers/disposable-database';
import { assertOptionalDisposableRedis } from '../helpers/disposable-redis';
import { withCiPostgresService } from '../helpers/ci-postgres-service';

export function assertIntegrationDatabase(
  env = process.env,
): DisposableDatabaseTarget {
  assertDisposableFlag(env);
  assertOptionalDisposableRedis(env);
  const runtime = parseDisposableDatabaseUrl(
    env.DATABASE_URL,
    'DATABASE_URL',
    'integration',
  );
  const direct = parseDisposableDatabaseUrl(
    env.DATABASE_DIRECT_URL,
    'DATABASE_DIRECT_URL',
    'integration',
  );
  const test = parseDisposableDatabaseUrl(
    env.DATABASE_URL_TEST,
    'DATABASE_URL_TEST',
    'integration',
  );
  assertSameDatabaseTarget(
    runtime,
    direct,
    'DATABASE_URL y DATABASE_DIRECT_URL',
  );
  assertSameDatabaseTarget(runtime, test, 'DATABASE_URL y DATABASE_URL_TEST');
  return withCiPostgresService(runtime, env);
}
