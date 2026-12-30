import { Client } from 'pg';
import {
  assertConnectedDatabaseTarget,
  assertDisposableFlag,
  assertSameDatabaseTarget,
  parseDisposableDatabaseUrl,
  DATABASE_IDENTITY_SQL,
  type ConnectedDatabase,
  type DisposableDatabaseTarget,
} from './disposable-database';

/** Call only after all candidate URLs have passed the pure allowlist. */
export async function verifyDisposableConnections(
  target: DisposableDatabaseTarget,
  urls: string[],
): Promise<void> {
  assertDisposableFlag();
  // Validate every URL before opening the first connection.
  for (const url of urls) {
    assertSameDatabaseTarget(
      target,
      parseDisposableDatabaseUrl(url, 'URL de pruebas', 'integration'),
      'URLs de pruebas',
    );
  }
  for (const connectionString of new Set(urls)) {
    const client = new Client({
      connectionString,
      connectionTimeoutMillis: 5_000,
      statement_timeout: 5_000,
    });
    let actual: ConnectedDatabase | undefined;
    try {
      await client.connect();
      const result = await client.query<ConnectedDatabase>(
        DATABASE_IDENTITY_SQL,
      );
      actual = result.rows[0];
    } catch {
      // Don't include URLs, credentials or arbitrary server error details.
      throw new Error(
        'No se pudo verificar la conexión PostgreSQL local desechable.',
      );
    } finally {
      await client.end().catch(() => undefined);
    }
    assertConnectedDatabaseTarget(target, actual);
  }
}
